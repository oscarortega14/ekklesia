import { createFileRoute } from '@tanstack/react-router'
import { motion, AnimatePresence } from "framer-motion"
import { useMemo, useState } from "react"
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Sidebar } from "@/components/dashboard/sidebar"
import { Header } from "@/components/dashboard/header"
import { ConfirmModal } from "@/components/dashboard/confirm-modal"
import { FormModal } from "@/components/dashboard/form-modal"
import { FormInput, FormSelect, FormFieldGroup } from "@/components/dashboard/form-input"
import { Button } from "@/components/ui/button"
import { useAuthStore } from '@/lib/auth/store'
import { useI18n, useRoleLabel } from '@/lib/i18n'
import { Pager } from '@/components/dashboard/pager'
import { usePagedList } from '@/hooks/use-paged-list'
import {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  type UserRow
} from '@/lib/api/users'
import { listChurches } from '@/lib/api/churches'
import {
  Users,
  Plus,
  Search,
  Mail,
  Church,
  User,
  MoreHorizontal,
  Edit2,
  Trash2
} from "lucide-react"

interface FormData {
  first_name: string
  last_name: string
  email: string
  phone: string
  password: string
  church_id: number | ''
}

const emptyForm: FormData = {
  first_name: '', last_name: '', email: '', phone: '', password: '', church_id: ''
}

function getInitials(name: string) {
  return name.split(" ").map((n) => n[0]).join("").toUpperCase()
}

function PastorPrincipalPastores() {
  const { t } = useI18n()
  const roleLabel = useRoleLabel()
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [selectedPastor, setSelectedPastor] = useState<UserRow | null>(null)
  const [activeMenu, setActiveMenu] = useState<number | null>(null)
  const [formData, setFormData] = useState<FormData>(emptyForm)

  const usersQ    = useQuery({ queryKey: ['users'],    queryFn: () => listUsers({ perPage: 100 }) })
  const churchesQ = useQuery({ queryKey: ['churches'], queryFn: () => listChurches({ perPage: 100 }) })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['users'] })
    qc.invalidateQueries({ queryKey: ['churches'] })
  }

  const createM = useMutation({
    mutationFn: createUser,
    onSuccess: () => { invalidate(); setIsCreateModalOpen(false); setFormData(emptyForm) }
  })
  const updateM = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateUser>[1] }) => updateUser(id, payload),
    onSuccess: () => { invalidate(); setIsEditModalOpen(false); setFormData(emptyForm); setSelectedPastor(null) }
  })
  const deleteM = useMutation({
    mutationFn: deleteUser,
    onSuccess: () => { invalidate(); setIsDeleteModalOpen(false); setSelectedPastor(null) }
  })

  const pastors = useMemo(
    () => (usersQ.data ?? []).filter((u) => u.role === 'pastor'),
    [usersQ.data]
  )

  const filteredPastors = useMemo(() => {
    const q = searchQuery.toLowerCase()
    if (!q) return pastors
    return pastors.filter((p) =>
      p.full_name.toLowerCase().includes(q) ||
      (p.email ?? '').toLowerCase().includes(q) ||
      (p.church_name ?? '').toLowerCase().includes(q)
    )
  }, [pastors, searchQuery])

  const { page, setPage, totalPages, pageItems: pagePastors } = usePagedList(filteredPastors, 9, searchQuery)

  const churchOptions = (churchesQ.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))

  const stats = [
    { label: t('pastors.statTotal'),      value: pastors.length },
    { label: t('pastors.statWithChurch'), value: pastors.filter((p) => p.church_id != null).length },
    { label: t('pastors.statUnassigned'), value: pastors.filter((p) => p.church_id == null).length }
  ]

  const openCreate = () => { setFormData(emptyForm); setIsCreateModalOpen(true) }
  const openEdit = (p: UserRow) => {
    setSelectedPastor(p)
    setFormData({
      first_name: p.first_name,
      last_name:  p.last_name,
      email:      p.email ?? '',
      phone:      '',
      password:   '',
      church_id:  p.church_id ?? ''
    })
    setIsEditModalOpen(true)
    setActiveMenu(null)
  }
  const openDelete = (p: UserRow) => { setSelectedPastor(p); setIsDeleteModalOpen(true); setActiveMenu(null) }

  const submitCreate = () => {
    createM.mutate({
      email:      formData.email,
      password:   formData.password,
      first_name: formData.first_name,
      last_name:  formData.last_name,
      phone:      formData.phone || undefined,
      role:       'pastor',
      church_id:  formData.church_id === '' ? undefined : Number(formData.church_id)
    })
  }
  const submitUpdate = () => {
    if (!selectedPastor) return
    updateM.mutate({
      id: selectedPastor.id,
      payload: {
        first_name: formData.first_name,
        last_name:  formData.last_name,
        phone:      formData.phone || undefined,
        church_id:  formData.church_id === '' ? undefined : Number(formData.church_id)
      }
    })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a1628] via-[#0f2035] to-[#0a1628]">
      <Sidebar role="lead_pastor" />

      <div className="lg:ml-64 transition-all duration-300">
        <Header
          title={t('pastors.title')}
          userName={user?.full_name ?? ''}
        />

        <main className="p-6">
          {/* Stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8"
          >
            {stats.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: index * 0.05 }}
                className="bg-gradient-to-br from-white/[0.08] to-white/[0.03] border border-white/10 rounded-xl p-4"
              >
                <p className="text-2xl font-bold text-white">{stat.value}</p>
                <p className="text-sm text-blue-300/60">{stat.label}</p>
              </motion.div>
            ))}
          </motion.div>

          {/* Toolbar */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="flex flex-col md:flex-row gap-4 mb-6"
          >
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-300/40" />
              <input
                type="text"
                placeholder={t('pastors.searchPh')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-blue-300/40 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
              />
            </div>
            <Button onClick={openCreate} variant="blue" className="gap-2">
              <Plus className="w-4 h-4" />
              {t('pastors.newPastor')}
            </Button>
          </motion.div>

          {usersQ.error && (
            <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {t('pastors.loadError')}
            </div>
          )}
          {(createM.error || updateM.error || deleteM.error) && (
            <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {t('common.saveError')}
            </div>
          )}

          {usersQ.isLoading ? (
            <div className="py-16 text-center text-blue-300/60">{t('common.loading')}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {pagePastors.map((pastor, index) => (
                <motion.div
                  key={pastor.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + index * 0.05 }}
                  className="bg-gradient-to-br from-white/[0.08] to-white/[0.03] border border-white/10 rounded-2xl overflow-hidden group hover:border-blue-500/30 transition-all"
                >
                  {/* Header with gradient */}
                  <div className="relative h-24 bg-gradient-to-br from-blue-600/30 to-blue-900/50">
                    <div className="absolute top-3 right-3">
                      <button
                        onClick={() => setActiveMenu(activeMenu === pastor.id ? null : pastor.id)}
                        className="p-2 rounded-lg bg-black/30 backdrop-blur-sm text-white hover:bg-black/50 transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      <AnimatePresence>
                        {activeMenu === pastor.id && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: -10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: -10 }}
                            className="absolute right-0 top-full mt-2 w-36 bg-[#0f2035] border border-white/10 rounded-xl shadow-2xl overflow-hidden z-20"
                          >
                            <button
                              onClick={() => openEdit(pastor)}
                              className="w-full px-4 py-2.5 flex items-center gap-2 text-sm text-white hover:bg-white/5 transition-colors"
                            >
                              <Edit2 className="w-4 h-4" />
                              {t('common.edit')}
                            </button>
                            <button
                              onClick={() => openDelete(pastor)}
                              className="w-full px-4 py-2.5 flex items-center gap-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                              {t('common.delete')}
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Avatar */}
                    <div className="absolute -bottom-10 left-1/2 -translate-x-1/2">
                      <div className="w-20 h-20 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-xl font-bold text-white border-4 border-[#0a1628]">
                        {getInitials(pastor.full_name)}
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="pt-12 pb-5 px-5">
                    <div className="text-center mb-4">
                      <h3 className="text-lg font-semibold text-white">{pastor.full_name}</h3>
                      <p className="text-sm text-blue-300/60">{roleLabel(pastor.role)}</p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-blue-300/60">
                        <Church className="w-4 h-4" />
                        <span>{pastor.church_name ?? t('pastors.noChurch')}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-blue-300/60">
                        <Mail className="w-4 h-4" />
                        <span className="truncate">{pastor.email ?? '—'}</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {!usersQ.isLoading && filteredPastors.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center py-20"
            >
              <Users className="w-16 h-16 text-blue-500/30 mb-4" />
              <p className="text-blue-300/60">{t('pastors.emptyNoResults')}</p>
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
        title={t('pastors.createTitle')}
        subtitle={t('pastors.createSubtitle')}
        icon={<User className="w-6 h-6" />}
        submitText={createM.isPending ? t('common.creating') : t('pastors.createSubmit')}
        size="lg"
      >
        <div className="space-y-4">
          <FormFieldGroup>
            <FormInput label={t('auth.firstName')} name="first_name" placeholder={t('pastors.fieldFirstNamePh')} value={formData.first_name} onChange={(v) => setFormData({ ...formData, first_name: v })} icon={User} required />
            <FormInput label={t('auth.lastName')} name="last_name" placeholder={t('pastors.fieldLastNamePh')} value={formData.last_name} onChange={(v) => setFormData({ ...formData, last_name: v })} icon={User} required />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('common.email')} name="email" type="email" placeholder={t('auth.emailPlaceholder')} value={formData.email} onChange={(v) => setFormData({ ...formData, email: v })} icon={Mail} required />
            <FormInput label={t('common.phone')} name="phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={formData.phone} onChange={(v) => setFormData({ ...formData, phone: v })} />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('auth.password')} name="password" type="password" placeholder={t('auth.passwordPlaceholder')} value={formData.password} onChange={(v) => setFormData({ ...formData, password: v })} required />
            <FormSelect label={t('pastors.fieldChurchAssigned')} name="church_id" value={String(formData.church_id)} onChange={(v) => setFormData({ ...formData, church_id: v ? Number(v) : '' })} options={churchOptions} icon={Church} />
          </FormFieldGroup>
          {createM.error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{t('pastors.createError')}</div>}
        </div>
      </FormModal>

      {/* Edit Modal */}
      <FormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSubmit={submitUpdate}
        title={t('pastors.editTitle')}
        subtitle={selectedPastor?.full_name}
        icon={<User className="w-6 h-6" />}
        submitText={updateM.isPending ? t('common.saving') : t('common.saveChanges')}
        size="lg"
      >
        <div className="space-y-4">
          <FormFieldGroup>
            <FormInput label={t('auth.firstName')} name="first_name" value={formData.first_name} onChange={(v) => setFormData({ ...formData, first_name: v })} icon={User} required />
            <FormInput label={t('auth.lastName')} name="last_name" value={formData.last_name} onChange={(v) => setFormData({ ...formData, last_name: v })} icon={User} required />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('common.phone')} name="phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={formData.phone} onChange={(v) => setFormData({ ...formData, phone: v })} />
            <FormSelect label={t('pastors.fieldChurchAssigned')} name="church_id" value={String(formData.church_id)} onChange={(v) => setFormData({ ...formData, church_id: v ? Number(v) : '' })} options={churchOptions} icon={Church} />
          </FormFieldGroup>
          {updateM.error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{t('common.saveError')}</div>}
        </div>
      </FormModal>

      {/* Delete Modal */}
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => selectedPastor && deleteM.mutate(selectedPastor.id)}
        title={t('pastors.deleteTitle')}
        message={`${t('pastors.confirmDeletePrefix')} "${selectedPastor?.full_name}"${t('pastors.deleteMsgSuffix')}`}
        confirmText={deleteM.isPending ? t('common.deleting') : t('common.yesDelete')}
        cancelText={t('common.cancel')}
        type="danger"
      />
    </div>
  )
}

export const Route = createFileRoute('/lead-pastor/pastors')({ component: PastorPrincipalPastores })
