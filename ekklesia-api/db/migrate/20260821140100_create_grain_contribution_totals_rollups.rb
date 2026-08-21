# frozen_string_literal: true

# Written by `rails generate grain:table contribution_totals_rollup` from
# ContributionTotalsRollup.
#
# Regenerate this whenever that definition changes: the table's shape and the
# tables it watches are both derived from it.
class CreateGrainContributionTotalsRollups < ActiveRecord::Migration[8.1]
  def up
    create_table :grain_contribution_totals_rollups, primary_key: [:ministry_id, :submitted_on, :church_id, :service_type, :type, :currency] do |t|
      t.bigint :ministry_id, null: false
      t.date :submitted_on, null: false
      t.bigint :church_id, null: false
      t.string :service_type, null: false
      t.string :type, null: false
      t.string :currency, null: false

      t.bigint :contributions, null: false, default: 0
      t.decimal :amount, null: false, default: 0
    end

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_attendance_reports_changed ON attendance_reports;
    SQL

    execute <<~SQL
      CREATE TRIGGER grain_attendance_reports_changed
      AFTER INSERT OR UPDATE OR DELETE ON attendance_reports
      FOR EACH ROW EXECUTE FUNCTION grain_record_change();
    SQL

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_contributions_changed ON contributions;
    SQL

    execute <<~SQL
      CREATE TRIGGER grain_contributions_changed
      AFTER INSERT OR UPDATE OR DELETE ON contributions
      FOR EACH ROW EXECUTE FUNCTION grain_record_change();
    SQL

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_services_changed ON services;
    SQL

    execute <<~SQL
      CREATE TRIGGER grain_services_changed
      AFTER INSERT OR UPDATE OF church_id, service_type OR DELETE ON services
      FOR EACH ROW EXECUTE FUNCTION grain_record_change();
    SQL
  end

  def down
    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_attendance_reports_changed ON attendance_reports;
    SQL

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_contributions_changed ON contributions;
    SQL

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_services_changed ON services;
    SQL

    drop_table :grain_contribution_totals_rollups
  end
end
