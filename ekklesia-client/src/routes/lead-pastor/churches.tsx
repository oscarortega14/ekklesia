import { createFileRoute } from '@tanstack/react-router'
import { motion } from "framer-motion"
import { useMemo, useState } from "react"
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Sidebar } from "@/components/dashboard/sidebar"
import { Header } from "@/components/dashboard/header"
import { NetflixCard } from "@/components/dashboard/netflix-card"
import { ConfirmModal } from "@/components/dashboard/confirm-modal"
import { FormModal } from "@/components/dashboard/form-modal"
import { FormInput, FormSelect, FormFieldGroup } from "@/components/dashboard/form-input"
import { Button } from "@/components/ui/button"
import { useAuthStore } from '@/lib/auth/store'
import { useI18n } from '@/lib/i18n'
import { Pager } from '@/components/dashboard/pager'
import { usePagedList } from '@/hooks/use-paged-list'
import {
  listChurches,
  createChurch,
  updateChurch,
  deleteChurch,
  type ChurchRow,
  type ChurchStatus
} from '@/lib/api/churches'
import {
  Church,
  Plus,
  Search,
  MapPin,
  Users,
  Mail,
  Phone,
  Building2
} from "lucide-react"

interface FormState {
  name: string
  city: string
  address: string
  email: string
  phone: string
  status: ChurchStatus
}

const emptyForm: FormState = {
  name: '', city: '', address: '', email: '', phone: '', status: 'active'
}

function PastorPrincipalIglesias() {
  const { t } = useI18n()
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [selectedChurch, setSelectedChurch] = useState<ChurchRow | null>(null)
  const [formData, setFormData] = useState<FormState>(emptyForm)

  const statusOptions: Array<{ value: ChurchStatus; label: string }> = [
    { value: 'active',   label: t('churches.statusActive') },
    { value: 'pending',  label: t('churches.statusPending') },
    { value: 'inactive', label: t('churches.statusInactive') }
  ]
  const statusLabel = (status: ChurchStatus) => statusOptions.find((o) => o.value === status)?.label ?? status

  const churchesQ = useQuery({ queryKey: ['churches'], queryFn: () => listChurches({ perPage: 100 }) })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['churches'] })
    qc.invalidateQueries({ queryKey: ['stats'] })
    qc.invalidateQueries({ queryKey: ['users'] })
  }

  const createM = useMutation({
    mutationFn: createChurch,
    onSuccess: () => { invalidate(); setIsCreateModalOpen(false); setFormData(emptyForm) }
  })
  const updateM = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateChurch>[1] }) => updateChurch(id, payload),
    onSuccess: () => { invalidate(); setIsEditModalOpen(false); setFormData(emptyForm); setSelectedChurch(null) }
  })
  const deleteM = useMutation({
    mutationFn: deleteChurch,
    onSuccess: () => { invalidate(); setIsDeleteModalOpen(false); setSelectedChurch(null) }
  })

  const churches = churchesQ.data ?? []

  const filteredChurches = useMemo(() => {
    const q = searchQuery.toLowerCase()
    if (!q) return churches
    return churches.filter((c) =>
      c.name.toLowerCase().includes(q) ||
      (c.lead_pastor_name ?? '').toLowerCase().includes(q) ||
      (c.city ?? '').toLowerCase().includes(q)
    )
  }, [churches, searchQuery])

  const { page, setPage, totalPages, pageItems: pageChurches } = usePagedList(filteredChurches, 9, searchQuery)

  const stats = [
    { label: t('churches.statMine'),     value: churches.length, icon: Church },
    { label: t('churches.statActive'),   value: churches.filter((c) => c.status === 'active').length, icon: Users },
    { label: t('churches.statPending'),  value: churches.filter((c) => c.status === 'pending').length, icon: Building2 },
    { label: t('churches.statInactive'), value: churches.filter((c) => c.status === 'inactive').length, icon: MapPin }
  ]

  const openCreate = () => { setFormData(emptyForm); setIsCreateModalOpen(true) }
  const openEdit = (c: ChurchRow) => {
    setSelectedChurch(c)
    setFormData({
      name:    c.name,
      city:    c.city ?? '',
      address: c.address ?? '',
      email:   c.email ?? '',
      phone:   c.phone ?? '',
      status:  c.status
    })
    setIsEditModalOpen(true)
  }
  const openDelete = (c: ChurchRow) => { setSelectedChurch(c); setIsDeleteModalOpen(true) }

  const submitCreate = () => {
    if (!formData.name) return
    createM.mutate({
      name:    formData.name,
      city:    formData.city || undefined,
      address: formData.address || undefined,
      email:   formData.email || undefined,
      phone:   formData.phone || undefined,
      status:  formData.status
    })
  }
  const submitUpdate = () => {
    if (!selectedChurch) return
    updateM.mutate({
      id: selectedChurch.id,
      payload: {
        name:    formData.name,
        city:    formData.city || undefined,
        address: formData.address || undefined,
        email:   formData.email || undefined,
        phone:   formData.phone || undefined,
        status:  formData.status
      }
    })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a1628] via-[#0f2035] to-[#0a1628]">
      <Sidebar role="lead_pastor" />

      <div className="lg:ml-64 transition-all duration-300">
        <Header
          title={t('churches.titleMine')}
          userName={user?.full_name ?? ''}        />

        <main className="p-6">
          {/* Stats Overview */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8"
          >
            {stats.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: index * 0.05 }}
                className="bg-gradient-to-br from-white/[0.08] to-white/[0.03] border border-white/10 rounded-xl p-4 flex items-center gap-4"
              >
                <div className="p-3 rounded-xl bg-blue-500/20">
                  <stat.icon className="w-5 h-5 text-blue-400" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">{stat.value}</p>
                  <p className="text-sm text-blue-300/60">{stat.label}</p>
                </div>
              </motion.div>
            ))}
          </motion.div>

          {/* Toolbar */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="flex flex-col md:flex-row gap-4 mb-8"
          >
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-300/40" />
              <input
                type="text"
                placeholder={t('churches.searchShort')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-blue-300/40 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
              />
            </div>
            <Button onClick={openCreate} variant="blue" className="gap-2">
              <Plus className="w-4 h-4" />
              {t('churches.newChurch')}
            </Button>
          </motion.div>

          {churchesQ.error && (
            <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {t('churches.loadError')}
            </div>
          )}
          {(createM.error || updateM.error || deleteM.error) && (
            <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {t('common.saveError')}
            </div>
          )}

          {/* Churches Grid */}
          {churchesQ.isLoading ? (
            <div className="py-16 text-center text-blue-300/60">{t('common.loading')}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {pageChurches.map((church, index) => (
                <NetflixCard
                  key={church.id}
                  title={church.name}
                  subtitle={`${t('churches.pastorPrefix')}: ${church.lead_pastor_name ?? t('churches.noPastor')}`}
                  badges={[{
                    label: statusLabel(church.status),
                    color: church.status === 'active' ? 'green' : church.status === 'pending' ? 'amber' : 'red'
                  }]}
                  stats={[
                    { label: '',                     value: church.city ?? '—', icon: <MapPin className="w-3 h-3" /> },
                    { label: t('churches.assigned'), value: church.users_count,  icon: <Users className="w-3 h-3" /> }
                  ]}
                  gradient={
                    index % 3 === 0
                      ? "from-blue-600/40 to-blue-900/60"
                      : index % 3 === 1
                        ? "from-indigo-600/40 to-indigo-900/60"
                        : "from-cyan-600/40 to-cyan-900/60"
                  }
                  delay={index * 0.05}
                  onView={() => openEdit(church)}
                  onEdit={() => openEdit(church)}
                  onDelete={() => openDelete(church)}
                />
              ))}
            </div>
          )}

          {!churchesQ.isLoading && filteredChurches.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center py-20"
            >
              <Church className="w-16 h-16 text-blue-500/30 mb-4" />
              <p className="text-blue-300/60">
                {churches.length === 0 ? t('churches.emptyNone') : t('churches.emptyNoResults')}
              </p>
            </motion.div>
          )}

          <Pager page={page} totalPages={totalPages} onPageChange={setPage} tone="dark" />
        </main>
      </div>

      {/* Create Modal */}
      <FormModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={submitCreate}
        title={t('churches.newChurch')}
        subtitle={t('churches.createSubtitleMine')}
        icon={<Church className="w-6 h-6" />}
        submitText={createM.isPending ? t('common.creating') : t('churches.createSubmit')}
        size="lg"
      >
        <div className="space-y-4">
          <FormFieldGroup>
            <FormInput label={t('churches.fieldName')} name="name" placeholder={t('churches.fieldNamePh')} value={formData.name} onChange={(v) => setFormData({ ...formData, name: v })} icon={Church} required />
            <FormSelect label={t('churches.fieldStatus')} name="status" value={formData.status} onChange={(v) => setFormData({ ...formData, status: v as ChurchStatus })} options={statusOptions} required />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('auth.city')} name="city" placeholder={t('churches.fieldCityPh')} value={formData.city} onChange={(v) => setFormData({ ...formData, city: v })} icon={MapPin} />
            <FormInput label={t('common.email')} name="email" type="email" placeholder={t('churches.emailPh')} value={formData.email} onChange={(v) => setFormData({ ...formData, email: v })} icon={Mail} />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('common.phone')} name="phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={formData.phone} onChange={(v) => setFormData({ ...formData, phone: v })} icon={Phone} />
            <FormInput label={t('churches.fieldAddress')} name="address" placeholder={t('churches.fieldAddressPh')} value={formData.address} onChange={(v) => setFormData({ ...formData, address: v })} icon={Building2} />
          </FormFieldGroup>
          {createM.error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{t('churches.createError')}</div>}
        </div>
      </FormModal>

      {/* Edit Modal */}
      <FormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSubmit={submitUpdate}
        title={t('churches.editTitle')}
        subtitle={selectedChurch?.name}
        icon={<Church className="w-6 h-6" />}
        submitText={updateM.isPending ? t('common.saving') : t('common.saveChanges')}
        size="lg"
      >
        <div className="space-y-4">
          <FormFieldGroup>
            <FormInput label={t('churches.fieldName')} name="name" value={formData.name} onChange={(v) => setFormData({ ...formData, name: v })} icon={Church} required />
            <FormSelect label={t('churches.fieldStatus')} name="status" value={formData.status} onChange={(v) => setFormData({ ...formData, status: v as ChurchStatus })} options={statusOptions} required />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('auth.city')} name="city" value={formData.city} onChange={(v) => setFormData({ ...formData, city: v })} icon={MapPin} />
            <FormInput label={t('common.email')} name="email" type="email" value={formData.email} onChange={(v) => setFormData({ ...formData, email: v })} icon={Mail} />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('common.phone')} name="phone" type="tel" value={formData.phone} onChange={(v) => setFormData({ ...formData, phone: v })} icon={Phone} />
            <FormInput label={t('churches.fieldAddress')} name="address" value={formData.address} onChange={(v) => setFormData({ ...formData, address: v })} icon={Building2} />
          </FormFieldGroup>
        </div>
      </FormModal>

      {/* Delete Modal */}
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => selectedChurch && deleteM.mutate(selectedChurch.id)}
        title={t('churches.deleteTitle')}
        message={`${t('churches.confirmDeletePrefix')} "${selectedChurch?.name}"${t('churches.deleteMsgSuffix')}`}
        confirmText={deleteM.isPending ? t('common.deleting') : t('common.yesDelete')}
        cancelText={t('common.cancel')}
        type="danger"
      />
    </div>
  )
}

export const Route = createFileRoute('/lead-pastor/churches')({ component: PastorPrincipalIglesias })
