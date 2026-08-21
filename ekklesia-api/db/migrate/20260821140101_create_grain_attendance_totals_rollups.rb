# frozen_string_literal: true

# Written by `rails generate grain:table attendance_totals_rollup` from
# AttendanceTotalsRollup.
#
# Regenerate this whenever that definition changes: the table's shape and the
# tables it watches are both derived from it.
class CreateGrainAttendanceTotalsRollups < ActiveRecord::Migration[8.1]
  def up
    create_table :grain_attendance_totals_rollups, primary_key: [:ministry_id, :submitted_on, :church_id, :service_type] do |t|
      t.bigint :ministry_id, null: false
      t.date :submitted_on, null: false
      t.bigint :church_id, null: false
      t.string :service_type, null: false

      t.bigint :reports, null: false, default: 0
      t.bigint :adults, null: false, default: 0
      t.bigint :youth, null: false, default: 0
      t.bigint :children, null: false, default: 0
      t.bigint :total, null: false, default: 0
    end

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_contributions_changed ON contributions;
    SQL

    execute <<~SQL
      CREATE TRIGGER grain_contributions_changed
      AFTER INSERT OR UPDATE OR DELETE ON contributions
      FOR EACH ROW EXECUTE FUNCTION grain_record_change();
    SQL

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_attendance_reports_changed ON attendance_reports;
    SQL

    execute <<~SQL
      CREATE TRIGGER grain_attendance_reports_changed
      AFTER INSERT OR UPDATE OR DELETE ON attendance_reports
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
      DROP TRIGGER IF EXISTS grain_contributions_changed ON contributions;
    SQL

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_attendance_reports_changed ON attendance_reports;
    SQL

    execute <<~SQL
      DROP TRIGGER IF EXISTS grain_services_changed ON services;
    SQL

    drop_table :grain_attendance_totals_rollups
  end
end
