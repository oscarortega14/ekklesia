import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { format } from 'date-fns'
import type { Locale as DateFnsLocale } from 'date-fns'
import { es as esLocale, enUS as enLocale } from 'date-fns/locale'
import { Sidebar } from '@/components/dashboard/sidebar'
import { Header } from '@/components/dashboard/header'
import { FormModal } from '@/components/dashboard/form-modal'
import { useI18n } from '@/lib/i18n'
import { useAuthStore, type AuthUser } from '@/lib/auth/store'
import {
  listChurchServices,
  createContribution,
  CONTRIBUTION_TYPES,
  type ChurchService,
  type ContributionType,
} from '@/lib/api/contributions'
import { CalendarClock, HandCoins, CheckCircle2, Wallet } from 'lucide-react'

type Role = AuthUser['role']

export function OfferingsPage({ role }: { role: Role }) {
  const { t, locale } = useI18n()
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const dateLocale = locale === 'en' ? enLocale : esLocale

  const servicesQ = useQuery({ queryKey: ['church-services'], queryFn: listChurchServices })
  const [activeService, setActiveService] = useState<ChurchService | null>(null)

  const services = servicesQ.data ?? []

  const handleSuccess = () => {
    qc.invalidateQueries({ queryKey: ['church-services'] })
    qc.invalidateQueries({ queryKey: ['stats'] })
    qc.invalidateQueries({ queryKey: ['reports'] })
    toast.success(t('offerings.savedToast'))
    setActiveService(null)
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar role={role} />
      <div className="lg:ml-64 transition-all duration-300">
        <Header title={t('offerings.title')} userName={user?.full_name ?? ''} />
        <main className="p-6 bg-white">
          {servicesQ.isLoading && <div className="p-6 text-slate-500">{t('common.loading')}</div>}
          {servicesQ.error && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {t('offerings.loadError')}
            </div>
          )}

          {!servicesQ.isLoading && !servicesQ.error && services.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mb-4">
                <Wallet className="w-9 h-9 text-blue-600" />
              </div>
              <p className="text-sm text-slate-500">{t('offerings.noServices')}</p>
            </div>
          )}

          {services.length > 0 && (
            <section>
              <header className="mb-4">
                <h2 className="text-lg font-semibold text-slate-900">{t('offerings.servicesHeader')}</h2>
              </header>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {services.map((svc) => (
                  <ServiceCard
                    key={svc.id}
                    service={svc}
                    onClick={() => setActiveService(svc)}
                    dateLocale={dateLocale}
                    t={t}
                  />
                ))}
              </div>
            </section>
          )}
        </main>
      </div>

      {activeService && (
        <RecordOfferingModal
          service={activeService}
          isOpen
          onClose={() => setActiveService(null)}
          onSuccess={handleSuccess}
          dateLocale={dateLocale}
          t={t}
        />
      )}
    </div>
  )
}

function ServiceCard({
  service, onClick, dateLocale, t,
}: {
  service: ChurchService
  onClick: () => void
  dateLocale: DateFnsLocale
  t: (k: string) => string
}) {
  const dateStr = service.scheduled_at
    ? format(new Date(service.scheduled_at), "EEEE d 'de' MMMM, HH:mm", { locale: dateLocale })
    : '—'

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="text-left bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:border-blue-400 hover:shadow-md transition-all"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-base font-semibold text-slate-900 mb-1">{service.service_type}</p>
        {service.has_contributions && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs">
            <CheckCircle2 className="w-3 h-3" />
            {t('offerings.hasContributions')}
          </span>
        )}
      </div>
      <p className="text-sm text-slate-500 capitalize flex items-center gap-1.5 mb-4">
        <CalendarClock className="w-4 h-4 text-slate-400" /> {dateStr}
      </p>
      <span className="inline-flex items-center justify-center w-full px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium">
        {t('offerings.recordButton')} →
      </span>
    </motion.button>
  )
}

function RecordOfferingModal({
  service, isOpen, onClose, onSuccess, dateLocale, t,
}: {
  service: ChurchService
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  dateLocale: DateFnsLocale
  t: (k: string) => string
}) {
  const [type, setType] = useState<ContributionType>('Offering')
  const [amount, setAmount] = useState<number | ''>('')
  const [notes, setNotes] = useState('')

  const mutation = useMutation({
    mutationFn: () =>
      createContribution({
        type,
        service_id: service.id,
        amount: typeof amount === 'number' ? amount : 0,
        notes: notes.trim() || undefined,
      }),
    onSuccess,
    onError: () => toast.error(t('offerings.saveFailedToast')),
  })

  const dateStr = service.scheduled_at
    ? format(new Date(service.scheduled_at), "EEEE d 'de' MMMM, HH:mm", { locale: dateLocale })
    : '—'

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (amount === '' || amount <= 0) return
    mutation.mutate()
  }

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={() => { if (amount !== '' && amount > 0) mutation.mutate() }}
      title={service.service_type}
      subtitle={dateStr}
      icon={<HandCoins className="w-6 h-6" />}
      submitText={mutation.isPending ? t('common.saving') : t('offerings.save')}
      cancelText={t('common.cancel')}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="contribution-type" className="block text-xs font-medium text-slate-500 mb-1">
            {t('offerings.typeLabel')}
          </label>
          <select
            id="contribution-type"
            value={type}
            onChange={(e) => setType(e.target.value as ContributionType)}
            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            {CONTRIBUTION_TYPES.map((ct) => (
              <option key={ct} value={ct}>{t(`contributionTypes.${ct}`)}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="contribution-amount" className="block text-xs font-medium text-slate-500 mb-1">
            {t('common.amount')}
          </label>
          <input
            id="contribution-amount"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            required
            value={amount}
            onChange={(e) => {
              const raw = e.target.value
              if (raw === '') { setAmount(''); return }
              const n = Number(raw)
              if (!Number.isNaN(n) && n >= 0) setAmount(n)
            }}
            placeholder="0.00"
            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-base font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <div>
          <label htmlFor="contribution-notes" className="block text-xs font-medium text-slate-500 mb-1">
            {t('offerings.notesLabel')}
          </label>
          <textarea
            id="contribution-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('offerings.notesPlaceholder')}
            maxLength={500}
            rows={3}
            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
      </form>
    </FormModal>
  )
}
