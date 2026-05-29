import { createFileRoute } from '@tanstack/react-router'
import { motion, AnimatePresence } from "framer-motion"
import { useMemo, useState } from "react"
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Sidebar } from "@/components/dashboard/sidebar"
import { Header } from "@/components/dashboard/header"
import { ConfirmModal } from "@/components/dashboard/confirm-modal"
import { FormModal } from "@/components/dashboard/form-modal"
import { FormInput, FormFieldGroup } from "@/components/dashboard/form-input"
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
import {
  Users,
  Plus,
  Search,
  Mail,
  Phone,
  User,
  Church,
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
}

const emptyForm: FormData = {
  first_name: '', last_name: '', email: '', phone: '', password: ''
}

function getInitials(name: string) {
  return name.split(" ").map((n) => n[0]).join("").toUpperCase()
}

function PastorAyudantes() {
  const { t } = useI18n()
  const roleLabel = useRoleLabel()
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [selectedHelper, setSelectedHelper] = useState<UserRow | null>(null)
  const [activeMenu, setActiveMenu] = useState<number | null>(null)
  const [formData, setFormData] = useState<FormData>(emptyForm)

  const usersQ = useQuery({ queryKey: ['users'], queryFn: () => listUsers({ perPage: 100 }) })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['users'] })

  const createM = useMutation({
    mutationFn: createUser,
    onSuccess: () => { invalidate(); setIsCreateModalOpen(false); setFormData(emptyForm) }
  })
  const updateM = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateUser>[1] }) => updateUser(id, payload),
    onSuccess: () => { invalidate(); setIsEditModalOpen(false); setFormData(emptyForm); setSelectedHelper(null) }
  })
  const deleteM = useMutation({
    mutationFn: deleteUser,
    onSuccess: () => { invalidate(); setIsDeleteModalOpen(false); setSelectedHelper(null) }
  })

  // Assistants assigned to this pastor's own church.
  const helpers = useMemo(
    () => (usersQ.data ?? []).filter((u) => u.role === 'assistant' && u.church_id === user?.church_id),
    [usersQ.data, user?.church_id]
  )

  const filteredHelpers = useMemo(() => {
    const q = searchQuery.toLowerCase()
    if (!q) return helpers
    return helpers.filter((h) =>
      h.full_name.toLowerCase().includes(q) ||
      (h.email ?? '').toLowerCase().includes(q)
    )
  }, [helpers, searchQuery])

  const { page, setPage, totalPages, pageItems: pageHelpers } = usePagedList(filteredHelpers, 8, searchQuery)

  const stats = [
    { label: t('assistants.statTotal'),     value: helpers.length, icon: Users },
    { label: t('assistants.statWithEmail'), value: helpers.filter((h) => h.email).length, icon: Mail }
  ]

  const openCreate = () => { setFormData(emptyForm); setIsCreateModalOpen(true) }
  const openEdit = (h: UserRow) => {
    setSelectedHelper(h)
    setFormData({
      first_name: h.first_name,
      last_name:  h.last_name,
      email:      h.email ?? '',
      phone:      '',
      password:   ''
    })
    setIsEditModalOpen(true)
    setActiveMenu(null)
  }
  const openDelete = (h: UserRow) => { setSelectedHelper(h); setIsDeleteModalOpen(true); setActiveMenu(null) }

  const submitCreate = () => {
    if (user?.church_id == null) return
    createM.mutate({
      email:      formData.email,
      password:   formData.password,
      first_name: formData.first_name,
      last_name:  formData.last_name,
      phone:      formData.phone || undefined,
      role:       'assistant',
      church_id:  user.church_id
    })
  }
  const submitUpdate = () => {
    if (!selectedHelper) return
    updateM.mutate({
      id: selectedHelper.id,
      payload: {
        first_name: formData.first_name,
        last_name:  formData.last_name,
        phone:      formData.phone || undefined
      }
    })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a1628] via-[#0f2035] to-[#0a1628]">
      <Sidebar role="pastor" />

      <div className="lg:ml-64 transition-all duration-300">
        <Header
          title={t('assistants.title')}
          userName={user?.full_name ?? ''}
        />

        <main className="p-6">
          {/* Stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-2 gap-4 mb-8"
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
                  <p className="text-xs text-blue-300/60">{stat.label}</p>
                </div>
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
                placeholder={t('assistants.searchPh')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-blue-300/40 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
              />
            </div>
            <Button onClick={openCreate} variant="blue" className="gap-2" disabled={user?.church_id == null}>
              <Plus className="w-4 h-4" />
              {t('assistants.newAssistant')}
            </Button>
          </motion.div>

          {usersQ.error && (
            <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {t('assistants.loadError')}
            </div>
          )}
          {(createM.error || updateM.error || deleteM.error) && (
            <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {t('common.saveError')}
            </div>
          )}

          {/* Helpers List */}
          {usersQ.isLoading ? (
            <div className="py-16 text-center text-blue-300/60">{t('common.loading')}</div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {pageHelpers.map((helper, index) => (
                <motion.div
                  key={helper.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.25 + index * 0.05 }}
                  className="bg-gradient-to-br from-white/[0.08] to-white/[0.03] border border-white/10 rounded-xl p-5 hover:border-blue-500/30 transition-all group"
                >
                  <div className="flex items-start gap-4">
                    {/* Avatar */}
                    <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-lg font-bold text-white flex-shrink-0">
                      {getInitials(helper.full_name)}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-base font-semibold text-white">{helper.full_name}</h3>
                          <p className="text-sm text-blue-300/60 mt-0.5">{helper.email ?? '—'}</p>
                        </div>

                        {/* Menu */}
                        <div className="relative">
                          <button
                            onClick={() => setActiveMenu(activeMenu === helper.id ? null : helper.id)}
                            className="p-2 rounded-lg text-blue-300/50 hover:text-white hover:bg-white/10 transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          <AnimatePresence>
                            {activeMenu === helper.id && (
                              <motion.div
                                initial={{ opacity: 0, scale: 0.95, y: -10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                                className="absolute right-0 top-full mt-1 w-36 bg-[#0f2035] border border-white/10 rounded-xl shadow-2xl overflow-hidden z-20"
                              >
                                <button
                                  onClick={() => openEdit(helper)}
                                  className="w-full px-4 py-2.5 flex items-center gap-2 text-sm text-white hover:bg-white/5 transition-colors"
                                >
                                  <Edit2 className="w-4 h-4" />
                                  {t('common.edit')}
                                </button>
                                <button
                                  onClick={() => openDelete(helper)}
                                  className="w-full px-4 py-2.5 flex items-center gap-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  {t('common.delete')}
                                </button>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>

                      {/* Info Row */}
                      <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-blue-300/60">
                        <span className="flex items-center gap-1">
                          <Church className="w-3 h-3" />
                          {helper.church_name ?? '—'}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300">
                          {roleLabel(helper.role)}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}

          {!usersQ.isLoading && filteredHelpers.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center py-20"
            >
              <Users className="w-16 h-16 text-blue-500/30 mb-4" />
              <p className="text-blue-300/60">{t('assistants.empty')}</p>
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
        title={t('assistants.createTitle')}
        subtitle={t('assistants.createSubtitle')}
        icon={<User className="w-6 h-6" />}
        submitText={createM.isPending ? t('common.creating') : t('assistants.createSubmit')}
        size="lg"
      >
        <div className="space-y-4">
          <FormFieldGroup>
            <FormInput label={t('auth.firstName')} name="first_name" placeholder={t('assistants.fieldFirstNamePh')} value={formData.first_name} onChange={(v) => setFormData({ ...formData, first_name: v })} icon={User} required />
            <FormInput label={t('auth.lastName')} name="last_name" placeholder={t('assistants.fieldLastNamePh')} value={formData.last_name} onChange={(v) => setFormData({ ...formData, last_name: v })} icon={User} required />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('common.email')} name="email" type="email" placeholder={t('auth.emailPlaceholder')} value={formData.email} onChange={(v) => setFormData({ ...formData, email: v })} icon={Mail} required />
            <FormInput label={t('common.phone')} name="phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={formData.phone} onChange={(v) => setFormData({ ...formData, phone: v })} icon={Phone} />
          </FormFieldGroup>
          <FormInput label={t('auth.password')} name="password" type="password" placeholder={t('auth.passwordPlaceholder')} value={formData.password} onChange={(v) => setFormData({ ...formData, password: v })} required />
          {createM.error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{t('assistants.createError')}</div>}
        </div>
      </FormModal>

      {/* Edit Modal */}
      <FormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSubmit={submitUpdate}
        title={t('assistants.editTitle')}
        subtitle={selectedHelper?.full_name}
        icon={<User className="w-6 h-6" />}
        submitText={updateM.isPending ? t('common.saving') : t('common.saveChanges')}
        size="lg"
      >
        <div className="space-y-4">
          <FormFieldGroup>
            <FormInput label={t('auth.firstName')} name="first_name" value={formData.first_name} onChange={(v) => setFormData({ ...formData, first_name: v })} icon={User} required />
            <FormInput label={t('auth.lastName')} name="last_name" value={formData.last_name} onChange={(v) => setFormData({ ...formData, last_name: v })} icon={User} required />
          </FormFieldGroup>
          <FormInput label={t('common.phone')} name="phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={formData.phone} onChange={(v) => setFormData({ ...formData, phone: v })} icon={Phone} />
          {updateM.error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{t('common.saveError')}</div>}
        </div>
      </FormModal>

      {/* Delete Modal */}
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => selectedHelper && deleteM.mutate(selectedHelper.id)}
        title={t('assistants.deleteTitle')}
        message={`${t('assistants.confirmDeletePrefix')} "${selectedHelper?.full_name}"${t('assistants.deleteMsgSuffix')}`}
        confirmText={deleteM.isPending ? t('common.deleting') : t('common.yesDelete')}
        cancelText={t('common.cancel')}
        type="danger"
      />
    </div>
  )
}

export const Route = createFileRoute('/pastor/assistants')({ component: PastorAyudantes })
