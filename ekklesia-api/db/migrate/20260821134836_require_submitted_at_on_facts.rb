class RequireSubmittedAtOnFacts < ActiveRecord::Migration[8.1]
  # Both models already guarantee a value (`self.submitted_at ||= Time.current`
  # in a before_save), so the nullable column only ever holds a null for rows
  # written outside ActiveRecord. Grain buckets facts by this column and puts the
  # bucket in the rollup's primary key, where Postgres rejects nulls, so the
  # guarantee has to live in the database too.
  def up
    %i[attendance_reports contributions].each do |table|
      # created_at, not Time.current: the callback would have stamped the row
      # when it was written, and backdating to now would move it into the wrong
      # day bucket.
      execute <<~SQL.squish
        UPDATE #{table} SET submitted_at = created_at WHERE submitted_at IS NULL
      SQL
      change_column_null table, :submitted_at, false
    end
  end

  def down
    change_column_null :attendance_reports, :submitted_at, true
    change_column_null :contributions, :submitted_at, true
  end
end
