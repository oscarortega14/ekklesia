require "rails_helper"

# Same contract as the attendance spec: the existing queries are the reference,
# and the rollup is filled by draining the triggers rather than by a backfill.
RSpec.describe ContributionTotalsRollup do
  let(:ministry) { create(:ministry) }
  let(:neighbour) { create(:ministry) }
  let(:church) { create(:church, ministry: ministry) }
  let(:reporter) { create(:user, :lead_pastor, ministry: ministry) }

  # This month and two months back, four contribution subtypes, and one in
  # dollars so the currency dimension has something to keep apart.
  before do
    ActsAsTenant.with_tenant(ministry) do
      give(:tithe, Time.current, amount: 1500)
      give(:tithe, Time.current, amount: 2500)
      give(:offering, Time.current, amount: 400)
      give(:donation, Time.current, amount: 900, currency: "USD")
      give(:covenant, 2.months.ago, amount: 3000)
    end
    ActsAsTenant.with_tenant(neighbour) do
      elsewhere = create(:church, ministry: neighbour)
      service = create(:service, ministry: neighbour, church: elsewhere, scheduled_at: Time.current)
      create(:tithe, service: service, ministry: neighbour,
                     reported_by: create(:user, :lead_pastor, ministry: neighbour),
                     amount: 7777, submitted_at: Time.current)
    end
    Grain::Worker.drain
  end

  def give(subtype, at, service_type: "Culto Dominical", **attributes)
    service = create(:service, ministry: ministry, church: church, scheduled_at: at, service_type: service_type)
    create(subtype, service: service, ministry: ministry, reported_by: reporter,
                    submitted_at: at, **attributes)
  end

  def mine
    described_class.for(ministry_id: ministry.id)
  end

  def this_month
    mine.between(Date.current.beginning_of_month, Date.current.end_of_month)
  end

  def reference
    Contribution.unscoped.where(ministry_id: ministry.id)
  end

  describe "against StatsController#contributions_breakdown" do
    it "matches the breakdown by type for the current month" do
      expected = reference.where(submitted_at: Time.current.all_month).group(:type).sum(:amount)

      expect(this_month.by(:type).amount).to eq(expected)
    end

    it "leaves out the months the endpoint leaves out" do
      # The covenant sits two months back, so it is in the rollup but not in
      # this window. A range that quietly included it would still look plausible.
      expect(this_month.amount).to eq(reference.where(submitted_at: Time.current.all_month).sum(:amount))
      expect(mine.amount).to eq(reference.sum(:amount))
      expect(mine.amount - this_month.amount).to eq(3000)
    end

    it "reads money back as a BigDecimal, not a Float" do
      # The endpoint calls .to_f on the way out; that has to be the last step, not
      # something that already happened inside the aggregate.
      expect(this_month.amount).to be_a(BigDecimal)
      expect(this_month.amount.to_f).to eq(reference.where(submitted_at: Time.current.all_month).sum(:amount).to_f)
    end
  end

  describe "against ReportsController#contributions_summary" do
    it "matches the count, the total and the breakdown" do
      expect(mine.contributions).to eq(reference.count)
      expect(mine.amount).to eq(reference.sum(:amount))
      expect(mine.by(:type).amount).to eq(reference.group(:type).sum(:amount))
    end

    it "matches with the service_type filter applied" do
      other_type = "Reunión Especial"
      ActsAsTenant.with_tenant(ministry) { give(:offering, Time.current, service_type: other_type, amount: 50) }
      Grain::Worker.drain
      expected = reference.joins(:service).where(services: { service_type: other_type })

      expect(mine.for(service_type: other_type).contributions).to eq(expected.count)
      expect(mine.for(service_type: other_type).amount).to eq(expected.sum(:amount))
    end
  end

  describe "currency" do
    it "keeps currencies apart instead of adding pesos to dollars" do
      expect(mine.by(:currency).amount).to eq(reference.group(:currency).sum(:amount))
      expect(mine.by(:currency).amount.keys).to match_array(%w[MXN USD])
    end

    it "still totals across them when asked, which is the caller's problem" do
      # Grain will add them: the dimension makes the mix visible, it does not
      # forbid it. This is here so nobody reads the split as a guarantee.
      expect(mine.amount).to eq(reference.sum(:amount))
    end
  end

  describe "tenant isolation" do
    it "leaves the neighbouring ministry out" do
      expect(mine.amount).to eq(reference.sum(:amount))
      expect(described_class.for(ministry_id: neighbour.id).amount).to eq(7777)
      expect(mine.amount + 7777).to eq(Contribution.unscoped.sum(:amount))
    end

    it "refuses to read without a ministry" do
      expect { described_class.by(:type).amount }.to raise_error(Grain::MissingTenantError)
    end

    it "spans every ministry only when asked to, which is what superadmin stats need" do
      expect(described_class.across_tenants.amount).to eq(Contribution.unscoped.sum(:amount))
    end
  end

  describe "staying in step with the source" do
    it "picks up a new contribution" do
      before_amount = mine.amount
      ActsAsTenant.with_tenant(ministry) { give(:firstfruit, Time.current, amount: 250) }
      Grain::Worker.drain

      expect(mine.amount).to eq(before_amount + 250)
      expect(described_class.verify).to be_clean
    end

    it "follows a corrected amount" do
      corrected = reference.order(:id).first
      ActsAsTenant.with_tenant(ministry) { corrected.update!(amount: corrected.amount + 111) }
      Grain::Worker.drain

      expect(mine.amount).to eq(reference.sum(:amount))
      expect(described_class.verify).to be_clean
    end

    it "empties a cell when its last contribution is deleted" do
      only_usd = reference.find_by!(currency: "USD")
      ActsAsTenant.with_tenant(ministry) { only_usd.destroy! }
      Grain::Worker.drain

      expect(mine.by(:currency).amount.keys).to eq(%w[MXN])
      expect(described_class.verify).to be_clean
    end
  end
end
