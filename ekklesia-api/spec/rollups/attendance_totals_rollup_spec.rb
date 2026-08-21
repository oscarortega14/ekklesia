require "rails_helper"

# The endpoints this rollup replaces are the reference implementation: every
# expectation runs Grain and the query it stands in for over the same rows, and
# compares the two. Expectations written against hand-computed numbers would only
# prove that a fixture agrees with itself.
#
# Nothing here backfills. The rows are created through ActiveRecord, so the
# triggers log them and `drain` is what fills the rollup — the same path
# production uses.
RSpec.describe AttendanceTotalsRollup do
  let(:ministry) { create(:ministry) }
  let(:neighbour) { create(:ministry) }
  let(:church) { create(:church, ministry: ministry) }
  let(:annex) { create(:church, ministry: ministry) }
  let(:reporter) { create(:user, :lead_pastor, ministry: ministry) }

  # Two churches, two months, two service types, and a second ministry whose
  # numbers must never appear in this one's.
  before do
    ActsAsTenant.with_tenant(ministry) do
      report(church, 3.months.ago, adults: 100, youth: 20, children: 5)
      report(church, 3.months.ago, adults: 80, youth: 10, children: 0)
      report(annex, 1.month.ago, adults: 40, youth: 0, children: 12)
      report(church, 1.month.ago, adults: 60, youth: 5, children: 3, service_type: "Reunión Especial")
    end
    ActsAsTenant.with_tenant(neighbour) do
      elsewhere = create(:church, ministry: neighbour)
      service = create(:service, ministry: neighbour, church: elsewhere, scheduled_at: 1.month.ago)
      create(:attendance_report, service: service, ministry: neighbour,
                                 reported_by: create(:user, :lead_pastor, ministry: neighbour),
                                 adults: 999, youth: 0, children: 0, submitted_at: 1.month.ago)
    end
    drain
  end

  def report(church, at, service_type: "Culto Dominical", **counts)
    service = create(:service, ministry: ministry, church: church, scheduled_at: at, service_type: service_type)
    create(:attendance_report, service: service, ministry: ministry, reported_by: reporter,
                               submitted_at: at, **counts)
  end

  def drain
    Grain::Worker.drain
  end

  def mine
    described_class.for(ministry_id: ministry.id)
  end

  def reference
    AttendanceReport.unscoped.where(ministry_id: ministry.id)
  end

  describe "against StatsController#attendance_timeline" do
    it "buckets by month the same way DATE_TRUNC does" do
      expected = reference.group("DATE_TRUNC('month', submitted_at)").sum(:total)
                          .transform_keys(&:to_date)

      expect(mine.by(submitted_on: :month).total).to eq(expected)
    end

    it "matches when narrowed to one church, the way a pastor sees it" do
      expected = reference.joins(:service).where(services: { church_id: church.id }).sum(:total)

      expect(mine.for(church_id: church.id).total).to eq(expected)
    end

    it "reads back as an Integer and not a BigDecimal" do
      # SUM over a bigint yields numeric in Postgres, so without the cast this
      # would be a BigDecimal that compares equal to the Integer it replaces and
      # serialises differently in JSON.
      expect(mine.total).to be_an(Integer)
    end
  end

  describe "against ReportsController#attendance_summary" do
    it "matches the count, the sum and the average" do
      count = reference.count
      total = reference.sum(:total)

      expect(mine.reports).to eq(count)
      expect(mine.total).to eq(total)
      expect(mine.average_total.round).to eq((total.to_f / count).round)
    end

    it "matches with the service_type filter applied" do
      expected = reference.joins(:service).where(services: { service_type: "Reunión Especial" })

      expect(mine.for(service_type: "Reunión Especial").reports).to eq(expected.count)
      expect(mine.for(service_type: "Reunión Especial").total).to eq(expected.sum(:total))
    end

    it "keeps the parts adding up to the whole" do
      expect(mine.adults + mine.youth + mine.children).to eq(mine.total)
    end
  end

  describe "tenant isolation" do
    it "leaves the neighbouring ministry out" do
      expect(mine.total).to eq(reference.sum(:total))
      expect(described_class.for(ministry_id: neighbour.id).total).to eq(999)
      # Neither read borrowed from the other: together they are everything there is.
      expect(mine.total + 999).to eq(AttendanceReport.unscoped.sum(:total))
    end

    it "refuses to read without a ministry" do
      expect { described_class.by(:church_id).total }.to raise_error(Grain::MissingTenantError)
    end

    it "spans every ministry only when asked to" do
      expect(described_class.across_tenants.total).to eq(AttendanceReport.unscoped.sum(:total))
    end
  end

  describe "staying in step with the source" do
    it "picks up a new report" do
      before_total = mine.total
      ActsAsTenant.with_tenant(ministry) { report(church, 1.month.ago, adults: 7, youth: 0, children: 0) }
      drain

      expect(mine.total).to eq(before_total + 7)
      expect(described_class.verify).to be_clean
    end

    it "follows an edited report" do
      subject_report = reference.order(:id).first
      ActsAsTenant.with_tenant(ministry) { subject_report.update!(adults: subject_report.adults + 11) }
      drain

      expect(mine.total).to eq(reference.sum(:total))
      expect(described_class.verify).to be_clean
    end

    it "empties a cell when its last report is deleted" do
      solitary = reference.joins(:service).where(services: { service_type: "Reunión Especial" }).sole
      ActsAsTenant.with_tenant(ministry) { solitary.destroy! }
      drain

      expect(mine.for(service_type: "Reunión Especial").reports).to eq(0)
      expect(described_class.verify).to be_clean
    end

    it "moves the cell when the service moves to another church" do
      moved = Service.unscoped.joins(:attendance_report)
                     .where(ministry_id: ministry.id, church_id: annex.id).sole
      expect(mine.for(church_id: annex.id).total).to be_positive

      ActsAsTenant.with_tenant(ministry) { moved.update!(church: church) }
      drain

      # The dimension lives on services, not on the fact, so this only works
      # because that table has a trigger of its own watching church_id.
      expect(mine.for(church_id: annex.id).reports).to eq(0)
      expect(mine.for(church_id: church.id).total).to eq(reference.sum(:total))
      expect(described_class.verify).to be_clean
    end
  end
end
