# frozen_string_literal: true

# Written by `rails generate grain:install`.
#
# Every table Grain watches gets an AFTER trigger that calls
# grain_record_change() and records what changed here. A worker
# reads this log forward by id, decides which rollups are affected, and prunes
# what it has processed.
class CreateGrainChangeLog < ActiveRecord::Migration[8.1]
  def up
    create_table :grain_change_log do |t|
      t.text :source_table, null: false
      t.text :row_id, null: false
      t.text :operation, null: false
      t.jsonb :previous
      t.datetime :created_at, null: false
    end

    execute <<~SQL
      CREATE OR REPLACE FUNCTION grain_record_change() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'INSERT' THEN
          INSERT INTO grain_change_log (source_table, row_id, operation, previous, created_at)
          VALUES (TG_TABLE_NAME, NEW.id::text, 'insert', NULL, clock_timestamp());
          RETURN NEW;
        ELSIF TG_OP = 'UPDATE' THEN
          INSERT INTO grain_change_log (source_table, row_id, operation, previous, created_at)
          VALUES (TG_TABLE_NAME, NEW.id::text, 'update', to_jsonb(OLD), clock_timestamp());
          RETURN NEW;
        ELSE
          INSERT INTO grain_change_log (source_table, row_id, operation, previous, created_at)
          VALUES (TG_TABLE_NAME, OLD.id::text, 'delete', to_jsonb(OLD), clock_timestamp());
          RETURN OLD;
        END IF;
      END;
      $$;
    SQL
  end

  def down
    execute "DROP FUNCTION IF EXISTS grain_record_change();"
    drop_table :grain_change_log
  end
end
