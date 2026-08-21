# frozen_string_literal: true

# Money per ministry, day, church, service type, contribution type and currency.
#
# Replaces the aggregation behind StatsController#contributions_breakdown and the
# summary of ReportsController#contributions. The row listings those endpoints
# also return stay where they are: a rollup answers totals, not rows.
class ContributionTotalsRollup < Grain::Rollup
  fact Contribution

  tenant    :ministry_id,  via: :ministry_id
  time      :submitted_on, via: :submitted_at, grain: :day
  dimension :church_id,    via: { service: :church_id }
  dimension :service_type, via: { service: :service_type }
  # The STI column. Offering, Tithe, Donation, Firstfruit, Covenant all live in
  # this one table, and the fact points at the table rather than at a subclass'
  # scope, so every subtype is counted.
  dimension :type, via: :type
  # A dimension, not something to sum across: adding pesos to dollars gives a
  # number that means nothing, and the MXN default hides that until the second
  # currency shows up.
  dimension :currency, via: :currency

  measure :contributions, count: true
  measure :amount, sum: "f.amount", type: :decimal
end
