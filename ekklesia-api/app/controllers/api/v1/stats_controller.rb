module Api
  module V1
    class StatsController < ApplicationController
      def show
        authorize :stats, :show?
        result = stats_for_current_user
        render json: result if result
      end

      def attendance_timeline
        authorize :stats, :show?

        # Upper bound where the old query had none. A submitted_at in the future
        # is a data error rather than a report, and the range has to be closed.
        query = rollup(AttendanceTotalsRollup)
                  .between(7.months.ago.beginning_of_month.to_date, Date.current)
        query = query.for(church_id: current_user.church_id) if own_church_only?

        timeline = query.by(submitted_on: :month).total.map do |month, total|
          {
            month: month.strftime("%Y-%m"),
            label: I18n.l(month, format: "%b").capitalize,
            total: total
          }
        end.sort_by { |p| p[:month] }

        render json: { timeline: timeline }
      end

      def contributions_breakdown
        authorize :stats, :show?

        query = rollup(ContributionTotalsRollup)
                  .between(Date.current.beginning_of_month, Date.current.end_of_month)
        query = query.for(church_id: current_user.church_id) if own_church_only?

        breakdown = query.by(:type).amount.map do |type, amount|
          # to_f, not the BigDecimal: it would serialise as a JSON string and
          # change what this endpoint has always returned.
          { type: type, amount: amount.to_f }
        end

        render json: { breakdown: breakdown }
      end

      private

      # Grain reads raw SQL against the rollup table, so acts_as_tenant's default
      # scope does not reach it and the tenant has to be named. A superadmin
      # spanning every ministry is the same case set_tenant already handles by
      # leaving current_tenant nil — said out loud here, because a read that
      # simply omitted the tenant would look identical and leak.
      def rollup(klass)
        tenant = ActsAsTenant.current_tenant
        tenant ? klass.for(ministry_id: tenant.id) : klass.across_tenants
      end

      def own_church_only?
        current_user.pastor? || current_user.assistant?
      end

      def stats_for_current_user
        case current_user.role.to_sym
        when :superadmin  then superadmin_stats
        when :lead_pastor then lead_pastor_stats
        when :pastor      then pastor_stats
        when :assistant   then assistant_stats
        else
          render json: { error: "No stats defined for role: #{current_user.role}" }, status: :unprocessable_entity
          nil
        end
      end

      # tenant is nil for superadmin → sees all records
      def superadmin_stats
        {
          total_churches:             Church.count,
          total_users:                User.where.not(role: :superadmin).count,
          services_this_month:        Service.where(scheduled_at: Time.current.all_month).count,
          total_contributions_amount: rollup(ContributionTotalsRollup).amount.to_f,
          total_attendance:           rollup(AttendanceTotalsRollup).total
        }
      end

      # tenant = ministry → auto-scoped by acts_as_tenant
      def lead_pastor_stats
        {
          churches_count:      Church.count,
          # User is not tenant-scoped via acts_as_tenant; filter by ministry_id manually.
          pastors_count:       User.where(role: :pastor, ministry_id: current_user.ministry_id).count,
          services_this_month: Service.where(scheduled_at: Time.current.all_month).count,
          total_attendance:    rollup(AttendanceTotalsRollup).total,
          total_contributions: rollup(ContributionTotalsRollup).amount.to_f
        }
      end

      def pastor_stats
        church_id = current_user.church_id
        total_services = Service.where(church_id: church_id).count
        pending_attendance = Service.where(church_id: church_id)
                                    .left_joins(:attendance_report)
                                    .where(attendance_reports: { id: nil })
                                    .count
        services_with_contributions = Service.where(church_id: church_id)
                                             .joins(:contributions)
                                             .distinct
                                             .count
        {
          services_count:             total_services,
          pending_attendance_reports: pending_attendance,
          pending_contributions:      total_services - services_with_contributions,
          # User is not tenant-scoped via acts_as_tenant; filter by church_id manually.
          assistants_count:           User.where(church_id: church_id, role: :assistant).count
        }
      end

      def assistant_stats
        {
          pending_service_requests: ServiceRequest.where(
                                      church_id: current_user.church_id,
                                      status:    :pending
                                    ).count,
          submitted_reports_count:  AttendanceReport.where(reported_by_id: current_user.id).count
        }
      end
    end
  end
end
