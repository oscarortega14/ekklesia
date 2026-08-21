# frozen_string_literal: true

# Attendance per ministry, day, church and service type.
#
# Replaces the aggregation behind StatsController#attendance_timeline and the
# summary of ReportsController#attendance.
class AttendanceTotalsRollup < Grain::Rollup
  fact AttendanceReport

  tenant    :ministry_id,  via: :ministry_id
  time      :submitted_on, via: :submitted_at, grain: :day
  dimension :church_id,    via: { service: :church_id }
  dimension :service_type, via: { service: :service_type }

  measure :reports,  count: true
  measure :adults,   sum: "f.adults",   type: :bigint
  measure :youth,    sum: "f.youth",    type: :bigint
  measure :children, sum: "f.children", type: :bigint
  # Stored even though it is adults + youth + children: the model computes it in
  # a before_save, so it is the column the endpoints actually sum, and summing
  # the parts instead would quietly disagree the day that callback changes.
  measure :total, sum: "f.total", type: :bigint

  ratio :average_total, of: :total, over: :reports
end
