# frozen_string_literal: true

Grain.configure do |config|
  # Table the database triggers write change events into. Changing it after the
  # install migration has run needs a new migration: the name is baked into the
  # trigger function.
  config.change_log_table = "grain_change_log"

  # Rows per batch when draining the change log or backfilling. Small enough to
  # keep transactions short, so a busy table is never blocked for long.
  config.batch_size = 1_000

  # Seconds a worker may run before yielding, so a large backlog cannot
  # monopolise a queue slot.
  config.max_run_seconds = 30

  # Queue Grain::DrainJob runs on.
  config.queue = :default

  # Zone the day buckets are cut in, which has to be the same one the endpoints
  # they replace already use, or a report near a month boundary lands in a
  # different bucket than the query it is compared against.
  #
  # tzinfo.name, not Time.zone.name: Rails calls it "Mexico City" and Postgres
  # only knows "America/Mexico_City". Today both are UTC and the distinction is
  # invisible, which is exactly when it gets hardcoded wrong.
  config.time_zone = Time.zone.tzinfo.name
end
