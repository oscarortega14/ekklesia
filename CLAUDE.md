# Ekklesia — aplicar Grain

Contexto de la gema: **`../grain/CLAUDE.md`** (leerlo primero; ahí están las decisiones tomadas y
los patrones de bug que ya mordieron). Este documento es solo lo específico de esta app.

## La app

`ekklesia-api`: Rails 8.1 API, Ruby 4.0.0, Postgres 17, RSpec (234 ejemplos, 0 fallas).
Gestión de ministerios religiosos. `ekklesia-client` es el frontend. Un solo repo git en la raíz.

- **Multi-tenant por fila con `acts_as_tenant :ministry`.** El tenant es `ministry_id` y está
  **como columna directa** en las tablas relevantes.
- Auth con rodauth + JWT, autorización con Pundit.
- Base de desarrollo: `docker compose up -d` en `ekklesia-api`, puerto **5435**, usuario y clave
  `postgres`.

```bash
cd ekklesia-api && docker compose up -d
mise exec ruby@4.0.0 -- bin/rails db:prepare
mise exec ruby@4.0.0 -- bundle exec rspec
```

**`mise exec ruby@4.0.0 --` no es opcional.** El `.ruby-version` dice `ruby-4.0.0` y el Gemfile lo
repite, pero mise resuelve 4.0.5 desde su config global y Bundler aborta con
`RubyVersionMismatch`. Es del entorno, no del proyecto.

## El dominio, en lo que importa para Grain

Dos tablas de hechos, ambas colgando de `services`:

| Tabla | Rol | Columnas relevantes |
|---|---|---|
| `contributions` | hecho (dinero) | `amount` decimal(12,2), `currency` (default MXN), `type` (STI), `ministry_id`, `service_id`, `reported_by_id`, `submitted_at` **null: false** |
| `attendance_reports` | hecho (asistencia) | `adults`, `youth`, `children`, `total` integers, `ministry_id`, `service_id`, `reported_by_id`, `submitted_at` **null: false** |
| `services` | dimensión | `church_id`, `ministry_id`, `scheduled_at`, `service_type`, `status` enum |
| `churches` | dimensión | `ministry_id`, `name`, `status` |

`Contribution` usa STI sobre `type`: `Offering`, `Tithe`, `Donation`, `Firstfruit`, `Covenant`.
`fact Contribution` apunta a la tabla, no al scope del modelo, así que entran todos los subtipos —
que es lo que se quiere. Todas las cadenas son `belongs_to` hacia arriba
(`contribution → service → church`), máximo dos saltos. Encaja con la regla de Grain sin forzar nada.

## Qué lee el rollup y qué no

`app/controllers/api/v1/stats_controller.rb` — **cambiado, los tres**:
- `attendance_timeline` y `contributions_breakdown`, con el filtro por iglesia de pastor y asistente
  como dimensión (`for(church_id:)`) en vez de un `joins(:service)`.
- `show`, solo `total_attendance` y los montos. `total_churches`, `total_users`,
  `pending_attendance_reports` y `pending_contributions` **no** son agregados de estos rollups:
  cuentan iglesias, usuarios y servicios *sin* reporte, que es una ausencia, no un hecho.

El helper `rollup(klass)` traduce el tenant: `ActsAsTenant.current_tenant` presente →
`for(ministry_id:)`; nulo (superadmin) → `across_tenants`. Es la misma bifurcación que ya hace
`set_tenant`, dicha en voz alta, porque una lectura que simplemente omitiera el tenant se vería
idéntica y filtraría.

`app/controllers/api/v1/reports_controller.rb` — **sin cambios, a propósito**. `attendance` y
`contributions` devuelven filas individuales **más** un `summary`. Las filas salen de la fuente por
definición, así que mover solo el `summary` al rollup mezclaría dos fuentes en una misma respuesta:
un reporte enviado hace veinte segundos aparecería en `rows` y no en `total_count`, hasta el
próximo drenado. Y no ahorraría casi nada — el endpoint ya recorre ese scope para armar las filas,
o sea que el `summary` viaja de pasajero. La dimensión `service_type` se declaró para este caso y
por ahora no la usa nadie; se queda porque quitarla obliga a regenerar la migración de tabla.

Nota importante: **agrupan por `submitted_at`, no por `service.scheduled_at`**, así que la
dimensión de tiempo es una columna local del hecho y no necesita salto.

## Los rollups

```ruby
class ContributionTotalsRollup < Grain::Rollup
  fact Contribution
  tenant    :ministry_id,  via: :ministry_id
  time      :submitted_on, via: :submitted_at, grain: :day
  dimension :church_id,    via: { service: :church_id }
  dimension :service_type, via: { service: :service_type }
  dimension :type,         via: :type       # el STI
  dimension :currency,     via: :currency
  measure :contributions, count: true
  measure :amount, sum: "f.amount", type: :decimal
end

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
  measure :total,    sum: "f.total",    type: :bigint
  ratio   :average_total, of: :total, over: :reports
end
```

`currency` va como dimensión a propósito: sumar montos de monedas distintas daría un número que
no significa nada, y el default `MXN` esconde el problema hasta que aparezca la segunda moneda.

`service_type` sale de `services`, o sea que ese trigger vigila una columna más y mover el tipo de
un servicio recomputa las celdas de sus hechos. Es correcto y es lo que se quiere.

## Los dos problemas que trajo esta app — ambos resueltos

Se dejan escritos porque son las dos cosas que ekklesia le enseñó a Grain, y la segunda es un
cambio incompatible que hay que saber explicar.

### 1. La dimensión de tiempo nulable — arreglado en los dos lados

`TypeResolver#dimension_nullable?` devolvía `false` **incondicionalmente** para dimensiones de
tiempo, aunque una fuente nulable produzca un bucket nulo que Postgres rechaza dentro de la llave
primaria. Ya reporta la nulabilidad de su columna de origen como cualquier otra.

**En esta app ya no bloquea.** `submitted_at` era nulable solo en el esquema: los dos modelos
hacen `self.submitted_at ||= Time.current` en un `before_save`
(`app/models/contribution.rb:12`, `app/models/attendance_report.rb:21`), así que ninguna fila
escrita por ActiveRecord tenía null. La migración `RequireSubmittedAtOnFacts` bajó esa garantía a
la base (`null: false` en ambas tablas, con backfill desde `created_at` — no `Time.current`, que
habría movido filas viejas al bucket de hoy). No había nulos que arreglar y la suite quedó verde.

Lo que sigue pendiente **en Grain**: que una dimensión de tiempo reporte la nulabilidad de su
columna de origen como cualquier otra. Y ojo con la salida alternativa: **excluir esas filas por
el `where` del hecho no es expresable hoy.** `Projection#conditions_for`
(`../grain/lib/grain/projection.rb:97-101`) solo construye igualdad; no hay forma de escribir
`IS NOT NULL`. Si esa va a ser la escotilla, es un tercer cambio en la gema, no una opción ya
disponible.

### 2. Grain no tenía aislamiento de tenant en las lecturas — era una fuga

`acts_as_tenant` pone un default scope en los modelos. **Grain no lo usa**: emite SQL crudo contra
la tabla de rollup, que es correcto para el worker (tiene que ver todos los tenants) pero
peligroso al leer. `Query` (`../grain/lib/grain/query.rb`) no tiene ninguna guarda: `for` es
opcional. Si alguien escribe

```ruby
ContributionTotalsRollup.by(:type).amount   # sin .for(ministry: ...)
```

obtiene los montos de **todos los ministerios**. No es un número equivocado, es una fuga de datos
entre inquilinos, y no falla ruidosamente.

Grain se posiciona como "multi-tenant de nacimiento", así que esto merece arreglarse en la gema y
no parchearse en la app. Propuesta a evaluar: que una lectura sin filtro de tenant **falle** salvo
que se pida explícitamente (`Rollup.across_tenants`), aprovechando que `tenant` ya es obligatorio.
Esa es la decisión de diseño más importante que deja esta app.

La escotilla no es hipotética: `superadmin_stats` (`stats_controller.rb`) suma sobre todos los
ministerios a propósito, y es un endpoint en producción. O sea que prohibir la lectura sin filtro
a secas no sirve; hace falta la forma explícita.

## Precondiciones que hoy se cumplen por accidente

- **La zona horaria coincide, y nadie la eligió.** `config.time_zone` está comentado
  (`config/application.rb:33`), o sea UTC, y `Grain.config.time_zone` también es UTC por defecto.
  Grain corta los buckets con `AT TIME ZONE` (`../grain/lib/grain/projection.rb:94`); los
  endpoints actuales usan `DATE_TRUNC` sobre la sesión y `Time.current.all_month` sobre la zona de
  Rails. Hoy dan lo mismo. **El día que alguien descomente la zona de México, los buckets se
  desfasan y los specs de comparación fallan en los bordes de mes.** Atar
  `Grain.config.time_zone` a `Time.zone` en el inicializador, no dejar los dos defaults sueltos.
- **`BigDecimal` contra `Float`.** Los endpoints hacen `.to_f`; un `measure ... type: :decimal`
  devuelve `BigDecimal`. Es exactamente el patrón «afirmar sobre números sin afirmar el tipo» del
  CLAUDE.md de la gema: `assert_equal 1400, BigDecimal(1400)` pasa. Los specs de comparación
  tienen que afirmar el tipo además del valor.
- **`use_transactional_fixtures = true`** (`spec/rails_helper.rb`) sirve: los triggers disparan
  dentro de la transacción y el drenaje corre en la misma conexión. Pero
  `maintain_test_schema!` carga `schema.rb`, que **no representa funciones ni triggers**, así que
  `Grain::Installer.install!` tiene que correr **después** de esa línea.

## Plan

1. ~~Migración `null: false` en `submitted_at` (ambas tablas)~~ — **hecho**
   (`RequireSubmittedAtOnFacts`, suite verde). Desbloqueó todo sin tocar la gema.
2. ~~Aislamiento de tenant en Grain~~ — **hecho**. Toda lectura exige el tenant y levanta
   `Grain::MissingTenantError` si falta o viene `nil`; cruzar inquilinos se pide por su nombre con
   `Rollup.across_tenants`, que es lo que usará `superadmin_stats`. La guarda vive en
   `Grain::TenantGuard`, fuera de `Query`. golbet no se rompió (su única lectura ya pasaba el
   tenant). Es un cambio incompatible y sale en 0.0.2.
3. ~~`TypeResolver#dimension_nullable?`~~ — **hecho**: una dimensión de tiempo reporta la
   nulabilidad de su columna de origen como cualquier otra, y una fuente nulable manda al rollup
   por el camino de llave suplente. Sigue sin poder escribirse `IS NOT NULL` en el `where` del
   hecho; si algún día hace falta, es otro cambio.
4. ~~Instalar y declarar~~ — **hecho**. `gem "grain", "~> 0.0.2"`, `grain:install`, los dos
   rollups en `app/rollups/`, sus migraciones de tabla y triggers, y el backfill corrido en
   desarrollo: 43 celdas de contribuciones, 24 de asistencia, `verify` limpio en las dos.
   `Grain.config.time_zone = Time.zone.tzinfo.name` en el inicializador — **`tzinfo.name`, no
   `Time.zone.name`**: Rails dice "Mexico City" y Postgres solo entiende "America/Mexico_City".
5. ~~`Grain::Installer.install!` en RSpec~~ — **hecho**, justo después de `maintain_test_schema!`.
6. ~~Specs de comparación~~ — **hecho**: `spec/rollups/`, 26 ejemplos. Cada uno corre Grain y la
   consulta que reemplaza sobre las mismas filas y las compara; ninguno afirma números escritos a
   mano. Se llenan drenando los triggers, no con `backfill`, o sea que ejercitan el camino de
   producción. **Comprobado que no pasan por vacío**: con los triggers caídos (o sea, después de un
   `db:test:prepare` sin el installer) fallan 22 de 26.
7. ~~Programar el worker~~ — **hecho y probado en Linux**. Solid Queue instalado y
   `Grain::DrainJob` en `config/recurring.yml`, cada minuto, en desarrollo y en producción. La app ya estaba configurada
   para Solid Queue —`queue.yml` con su `polling_interval` afinado, `recurring.yml` con entradas
   propias, `bin/jobs`, el plugin en `puma.rb`, `SOLID_QUEUE_IN_PUMA` en el deploy— y solo faltaba
   la gema, así que `NotifyJob` corría en memoria y se perdía en cada reinicio. Eso también quedó
   arreglado, de paso. Ver más abajo: **el supervisor no arranca en esta máquina**.
8. ~~Cambiar los endpoints~~ — **hecho**. Los tres de `stats` leen el rollup; `reports` se queda en
   la fuente por la razón de arriba. Las 18 pruebas de `stats_spec` fallaron primero, las 9 que
   leen agregados, todas por no drenar: es el patrón documentado, y se arregla con un
   `Grain::Worker.drain` al final de cada `before` que crea hechos. **El plan está terminado.**

## Lo que quedó instalado

```
app/rollups/{contribution,attendance}_totals_rollup.rb
config/initializers/grain.rb          # time_zone atado a Time.zone.tzinfo.name
db/migrate/*_create_grain_change_log.rb
db/migrate/*_create_grain_{contribution,attendance}_totals_rollups.rb
spec/rollups/*_spec.rb                # 26 ejemplos, la comparación contra los endpoints
config/recurring.yml                  # grain_drain, cada minuto
db/queue_schema.rb                    # Solid Queue, base `queue` aparte como en producción
                                      #   ya estaba desde el commit inicial, de una versión vieja
                                      #   de la gema: le faltaban solid_queue_batches y batch_id
```

`config/database.yml` pasó a multi-base en **desarrollo** (`primary` + `queue`), igual que
producción, para que la cola viva en el mismo lugar en los dos entornos. En pruebas se queda con
una sola base y `queue_adapter = :test`: los jobs se afirman, no se corren, así que la base de test
no necesita ninguna tabla de Solid Queue.

Triggers sobre `contributions` y `attendance_reports` (todos los updates: las medidas salen de SQL
arbitrario) y sobre `services` (solo `church_id` y `service_type`). Mover un servicio de iglesia
recomputa las celdas de sus hechos, y hay un spec que lo prueba.

**Regenerar la migración de tabla cada vez que cambie una definición de rollup** — la forma de la
tabla y la lista de columnas vigiladas salen de ahí.

## El supervisor de Solid Queue: funciona en Linux, no arranca en este macOS

**Probado de punta a punta en Linux.** Con un contenedor `ruby:4.0.0-slim` en la red del Postgres
de desarrollo, `bin/jobs` levanta supervisor, dispatcher, scheduler y worker, y el drenado ocurre
solo. La prueba, escribiendo **directo en Postgres** para que no hubiera Ruby en el camino de la
escritura:

```
INSERT INTO contributions ... ;
justo tras el INSERT -> f|1     # rollup != fuente, 1 pendiente en el change log
drenado solo a los 9s -> t|0    # sin que nadie encolara nada
```

`grain_drain / every minute` registrada, 3 ejecuciones recurrentes, 3 `Grain::DrainJob` terminados,
0 fallidos.

**En este macOS `bin/jobs` muere con segfault de `pg`** en el proceso hijo justo después del
`fork`, al abrir su conexión (`PG::Connection#connect_start`). No es la configuración y no es el
binario precompilado: se reprodujo igual con `pg` compilado de fuente contra la libpq de homebrew,
y con `DB_HOST` en IP para saltarse el DNS. Es fork + libpq bajo Ruby 4.0.0 en Darwin. Como
producción es Linux, no bloquea nada más que el desarrollo local.

Para desarrollo local en esta máquina: el contenedor de arriba, o `bin/rails grain:drain` a mano.
Un runner que levante scheduler y worker en un solo proceso (no forkean) también sirve y está
probado, pero no quedó escrito en ningún lado.

## CI

**Nunca había corrido.** El workflow vivía en `ekklesia-api/.github/workflows/ci.yml` y GitHub solo
lee `.github/workflows/` en la **raíz del repositorio**, que es un nivel más arriba. `gh run list`
y `gh workflow list` no devolvían nada: cero ejecuciones desde que existe el repo. Movido a la
raíz, con `defaults.run.working-directory: ekklesia-api` para que los pasos sigan corriendo dentro
de la app, y el `directory` de bundler en `dependabot.yml` corregido a `/ekklesia-api`.

La suite ahora corre, en `bin/ci` y en un job `test` con Postgres 17 de servicio. Es lo que le da
sentido a `spec/rollups/`: esos 26 ejemplos existen para fallar el día que Grain y la
implementación de referencia se separen, y sin nadie que los corra, ese día pasa en silencio.

Con Grain 0.0.2 publicada, el Gemfile la toma de RubyGems y no por `path:`. Eso sacó el paso de
clonarla que los tres jobs necesitaban, dejó a CI probando contra una versión fijada en el lock en
vez de contra el `main` de la gema, y destrabó el build del Dockerfile, que no podía funcionar
mientras la dependencia apuntara fuera del contexto de build.

**Para volver a trabajar las dos a la vez** —arreglar algo en Grain y probarlo aquí— hay que
cambiar la línea a `path: "../../grain"` mientras dure, y devolverla a la versión antes de
commitear. No hay atajo: una dependencia de RubyGems no mira el directorio de al lado.

**`grain:verify` no va en CI**, contra lo que yo mismo sugerí antes: la base de pruebas queda
vacía por las transacciones, así que verificaría un rollup vacío contra una fuente vacía y saldría
limpio siempre. Va donde hay datos — una entrada recurrente en producción.

### Lo que quedó en rojo, y ya estaba así

- **Rubocop: 120 ofensas** en 150 archivos, 111 autocorregibles, casi todas comillas simples contra
  el `omakase` que el proyecto declara. Es el estilo de todo el código contra el del linter; el
  arreglo es una decisión, no un parche.
- **bundler-audit: 104 avisos en 13 gemas**, incluidas `jwt`, `puma`, `nokogiri`, `mail` y
  `activestorage`. Actualizar `jwt` toca la autenticación, así que no es un `bundle update` a
  ciegas.

Arreglados de paso, porque eran de una línea: `brakeman` 8.0.4 → 8.0.6 (no reportaba ni una
vulnerabilidad; fallaba solo porque `bin/brakeman` fuerza `--ensure-latest` y salía 5) y
`websocket-driver` 0.8.0 → 0.8.2 (tres CVE, una de severidad alta).

## Al cambiar un endpoint, dos trampas

- **Los `.to_f` no son decorativos.** Una medida `decimal` vuelve como `BigDecimal`, y un
  `BigDecimal` se serializa a JSON **como string**: `"amount": "100.0"` en vez de `100.0`. Sin el
  `.to_f` el contrato del endpoint cambia sin que falle nada del lado de Ruby.
- **Cualquier spec que toque un endpoint con rollup tiene que drenar.** Los triggers solo escriben
  al change log; en producción `Grain::DrainJob` lo vacía cada minuto, en pruebas no lo vacía
  nadie. Un spec sin drenar lee ceros.

## Por qué esta app, siendo chica

24 reportes de asistencia y 70 contribuciones en desarrollo: **aquí no hay ganancia de velocidad
que presumir.** El valor de esta integración es validar el aislamiento multi-tenant, que es la
pata que golbet no tenía. No confundirla con la validación de mercado: las 5-10 conversaciones del
punto 4 de `../grain/CLAUDE.md` siguen sin hacerse, y esto no las avanza.
