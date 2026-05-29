import { createFileRoute } from '@tanstack/react-router'
import { motion, AnimatePresence } from 'framer-motion'
import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Sidebar } from '@/components/dashboard/sidebar'
import { Header } from '@/components/dashboard/header'
import { ConfirmModal } from '@/components/dashboard/confirm-modal'
import { FormModal } from '@/components/dashboard/form-modal'
import { FormInput, FormSelect, FormFieldGroup } from '@/components/dashboard/form-input'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/lib/auth/store'
import { useI18n, useRoleLabel } from '@/lib/i18n'
import { DetailModal } from '@/components/dashboard/detail-modal'
import { Pager } from '@/components/dashboard/pager'
import { usePagedList } from '@/hooks/use-paged-list'
import {
  Users,
  Plus,
  Search,
  Mail,
  Phone,
  Shield,
  User,
  Church,
  MoreHorizontal,
  Edit2,
  Trash2,
  Eye,
  Crown
} from 'lucide-react'
import {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  type UserRow,
  type UserRole
} from '@/lib/api/users'
import { listChurches } from '@/lib/api/churches'
import { listMinistries } from '@/lib/api/ministries'

const roleBadgeColors: Record<UserRole, string> = {
  lead_pastor: 'bg-purple-100 text-purple-700 border-purple-200',
  pastor:      'bg-blue-100 text-blue-700 border-blue-200',
  assistant:   'bg-cyan-100 text-cyan-700 border-cyan-200'
}

function getRoleIcon(role: UserRole) {
  switch (role) {
    case 'lead_pastor': return <Crown className="w-4 h-4" />
    case 'pastor':      return <Shield className="w-4 h-4" />
    default:            return <User className="w-4 h-4" />
  }
}

function getInitials(name: string) {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase()
}

interface FormData {
  first_name: string
  last_name: string
  email: string
  phone: string
  password: string
  role: UserRole | ''
  church_id: number | ''
  ministry_id: number | ''
}

const emptyForm: FormData = {
  first_name: '', last_name: '', email: '', phone: '', password: '', role: '', church_id: '', ministry_id: ''
}

function SuperAdminUsuarios() {
  const { t } = useI18n()
  const roleLabel = useRoleLabel()
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all')
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null)
  const [viewUser, setViewUser] = useState<UserRow | null>(null)
  const [activeMenu, setActiveMenu] = useState<number | null>(null)
  const [formData, setFormData] = useState<FormData>(emptyForm)

  const usersQ      = useQuery({ queryKey: ['users'],      queryFn: () => listUsers({ perPage: 100 }) })
  const churchesQ   = useQuery({ queryKey: ['churches'],   queryFn: () => listChurches({ perPage: 100 }) })
  const ministriesQ = useQuery({ queryKey: ['ministries'], queryFn: listMinistries })

  const createM = useMutation({
    mutationFn: createUser,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['churches'] })
      qc.invalidateQueries({ queryKey: ['stats'] })
      setIsCreateModalOpen(false)
      setFormData(emptyForm)
    }
  })
  const updateM = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateUser>[1] }) => updateUser(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['churches'] })
      qc.invalidateQueries({ queryKey: ['stats'] })
      setIsEditModalOpen(false)
      setFormData(emptyForm)
      setSelectedUser(null)
    }
  })
  const deleteM = useMutation({
    mutationFn: deleteUser,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['churches'] })
      qc.invalidateQueries({ queryKey: ['stats'] })
      setIsDeleteModalOpen(false)
      setSelectedUser(null)
    }
  })

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase()
    return (usersQ.data ?? []).filter((u) => {
      const matchesQ = !q ||
        u.full_name.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        (u.church_name ?? '').toLowerCase().includes(q)
      const matchesRole = roleFilter === 'all' || u.role === roleFilter
      return matchesQ && matchesRole
    })
  }, [usersQ.data, searchQuery, roleFilter])

  const { page, setPage, totalPages, pageItems } = usePagedList(filtered, 10, `${searchQuery}|${roleFilter}`)

  const churchOptions   = (churchesQ.data   ?? []).map((c) => ({ value: String(c.id), label: c.name }))
  const ministryOptions = (ministriesQ.data ?? []).map((m) => ({ value: String(m.id), label: m.name }))
  const roleOptions: Array<{ value: UserRole; label: string }> = [
    { value: 'lead_pastor', label: roleLabel('lead_pastor') },
    { value: 'pastor',      label: roleLabel('pastor') },
    { value: 'assistant',   label: roleLabel('assistant') }
  ]

  const openCreate = () => { setFormData(emptyForm); setIsCreateModalOpen(true) }
  const openEdit = (u: UserRow) => {
    setSelectedUser(u)
    setFormData({
      first_name:  u.first_name,
      last_name:   u.last_name,
      email:       u.email ?? '',
      phone:       '',
      password:    '',
      role:        u.role,
      church_id:   u.church_id ?? '',
      ministry_id: u.ministry_id ?? ''
    })
    setIsEditModalOpen(true)
    setActiveMenu(null)
  }
  const openDelete = (u: UserRow) => { setSelectedUser(u); setIsDeleteModalOpen(true); setActiveMenu(null) }

  const submitCreate = () => {
    if (!formData.role) return
    createM.mutate({
      email:       formData.email,
      password:    formData.password,
      first_name:  formData.first_name,
      last_name:   formData.last_name,
      phone:       formData.phone || undefined,
      role:        formData.role,
      church_id:   formData.church_id   === '' ? undefined : Number(formData.church_id),
      ministry_id: formData.ministry_id === '' ? undefined : Number(formData.ministry_id)
    })
  }
  const submitUpdate = () => {
    if (!selectedUser) return
    updateM.mutate({
      id: selectedUser.id,
      payload: {
        first_name: formData.first_name,
        last_name:  formData.last_name,
        phone:      formData.phone || undefined,
        church_id:  formData.church_id === '' ? undefined : Number(formData.church_id)
      }
    })
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar role="superadmin" />

      <div className="lg:ml-64 transition-all duration-300">
        <Header
          title={t('users.title')}
          userName={user?.full_name ?? ''}
        />

        <main className="p-6 bg-white">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8"
          >
            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-blue-100">
                <Users className="w-5 h-5 text-blue-700" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900">{usersQ.data?.length ?? 0}</p>
                <p className="text-sm text-slate-500">{t('users.statTotal')}</p>
              </div>
            </div>
          </motion.div>

          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder={t('users.searchPh')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all"
              />
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-300">
                {(['all', 'lead_pastor', 'pastor', 'assistant'] as const).map((role) => (
                  <button
                    key={role}
                    onClick={() => setRoleFilter(role)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      roleFilter === role ? 'bg-blue-100 text-blue-700' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {role === 'all' ? t('users.filterAll') : roleLabel(role)}
                  </button>
                ))}
              </div>

              <Button onClick={openCreate} variant="blue" className="gap-2">
                <Plus className="w-4 h-4" />
                {t('users.newUser')}
              </Button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 shadow-sm rounded-2xl overflow-hidden">
            {usersQ.isLoading && <div className="p-6 text-slate-500">{t('common.loading')}</div>}
            {usersQ.error && <div className="p-6 text-red-700">{t('users.loadError')}</div>}
            {!usersQ.isLoading && !usersQ.error && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('users.colUser')}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('users.colRole')}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('users.colChurch')}</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('common.actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pageItems.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50 transition-colors group">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-200 to-blue-300 flex items-center justify-center text-sm font-medium text-blue-900">
                              {getInitials(u.full_name)}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-slate-900">{u.full_name}</p>
                              <p className="text-xs text-slate-500">{u.email ?? '—'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${roleBadgeColors[u.role]}`}>
                            {getRoleIcon(u.role)}
                            {roleLabel(u.role)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2 text-sm text-slate-700">
                            <Church className="w-4 h-4 text-slate-400" />
                            {u.church_name ?? '—'}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="relative flex justify-end">
                            <button
                              onClick={() => setActiveMenu(activeMenu === u.id ? null : u.id)}
                              className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            <AnimatePresence>
                              {activeMenu === u.id && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.95, y: -10 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.95, y: -10 }}
                                  className="absolute right-0 top-full mt-1 w-40 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-20"
                                >
                                  <button
                                    onClick={() => { setViewUser(u); setActiveMenu(null) }}
                                    className="w-full px-4 py-2.5 flex items-center gap-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                                  >
                                    <Eye className="w-4 h-4" />
                                    {t('users.viewProfile')}
                                  </button>
                                  <button
                                    onClick={() => openEdit(u)}
                                    className="w-full px-4 py-2.5 flex items-center gap-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                    {t('common.edit')}
                                  </button>
                                  <button
                                    onClick={() => openDelete(u)}
                                    className="w-full px-4 py-2.5 flex items-center gap-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    {t('common.delete')}
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filtered.length === 0 && (
                      <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-500">{t('common.noResults')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <Pager page={page} totalPages={totalPages} onPageChange={setPage} tone="light" />
        </main>
      </div>

      <FormModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={submitCreate}
        title={t('users.createTitle')}
        subtitle={t('users.createSubtitle')}
        icon={<User className="w-6 h-6" />}
        submitText={createM.isPending ? t('common.creating') : t('users.createSubmit')}
        size="lg"
      >
        <div className="space-y-4">
          <FormFieldGroup>
            <FormInput label={t('auth.firstName')} name="first_name" placeholder={t('users.fieldFirstNamePh')} value={formData.first_name} onChange={(v) => setFormData({ ...formData, first_name: v })} icon={User} required />
            <FormInput label={t('auth.lastName')} name="last_name" placeholder={t('users.fieldLastNamePh')} value={formData.last_name} onChange={(v) => setFormData({ ...formData, last_name: v })} icon={User} required />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('common.email')} name="email" type="email" placeholder={t('auth.emailPlaceholder')} value={formData.email} onChange={(v) => setFormData({ ...formData, email: v })} icon={Mail} required />
            <FormInput label={t('common.phone')} name="phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={formData.phone} onChange={(v) => setFormData({ ...formData, phone: v })} icon={Phone} />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('auth.password')} name="password" type="password" placeholder={t('users.passwordPh')} value={formData.password} onChange={(v) => setFormData({ ...formData, password: v })} required />
            <FormSelect label={t('users.fieldRole')} name="role" value={formData.role} onChange={(v) => setFormData({ ...formData, role: v as UserRole })} options={roleOptions} icon={Shield} required />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormSelect label={t('users.fieldMinistry')} name="ministry_id" value={String(formData.ministry_id)} onChange={(v) => setFormData({ ...formData, ministry_id: v ? Number(v) : '' })} options={ministryOptions} icon={Shield} required />
            <FormSelect label={t('users.fieldChurch')} name="church_id" value={String(formData.church_id)} onChange={(v) => setFormData({ ...formData, church_id: v ? Number(v) : '' })} options={churchOptions} icon={Church} />
          </FormFieldGroup>
          {createM.error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{t('users.createError')}</div>}
        </div>
      </FormModal>

      <FormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSubmit={submitUpdate}
        title={t('users.editTitle')}
        subtitle={selectedUser?.full_name}
        icon={<User className="w-6 h-6" />}
        submitText={updateM.isPending ? t('common.saving') : t('common.saveChanges')}
        size="lg"
      >
        <div className="space-y-4">
          <FormFieldGroup>
            <FormInput label={t('auth.firstName')} name="first_name" placeholder={t('users.fieldFirstNamePh')} value={formData.first_name} onChange={(v) => setFormData({ ...formData, first_name: v })} icon={User} required />
            <FormInput label={t('auth.lastName')} name="last_name" placeholder={t('users.fieldLastNamePh')} value={formData.last_name} onChange={(v) => setFormData({ ...formData, last_name: v })} icon={User} required />
          </FormFieldGroup>
          <FormFieldGroup>
            <FormInput label={t('common.phone')} name="phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={formData.phone} onChange={(v) => setFormData({ ...formData, phone: v })} icon={Phone} />
            <FormSelect label={t('users.fieldChurch')} name="church_id" value={String(formData.church_id)} onChange={(v) => setFormData({ ...formData, church_id: v ? Number(v) : '' })} options={churchOptions} icon={Church} />
          </FormFieldGroup>
          {updateM.error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{t('common.saveError')}</div>}
        </div>
      </FormModal>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => selectedUser && deleteM.mutate(selectedUser.id)}
        title={t('users.deleteTitle')}
        message={`${t('users.confirmDeletePrefix')} "${selectedUser?.full_name}"${t('users.deleteMsgSuffix')}`}
        confirmText={deleteM.isPending ? t('common.deleting') : t('common.yesDelete')}
        cancelText={t('common.cancel')}
        type="danger"
      />

      <DetailModal
        isOpen={viewUser !== null}
        onClose={() => setViewUser(null)}
        title={viewUser?.full_name ?? ''}
        subtitle={viewUser ? roleLabel(viewUser.role) : undefined}
        rows={viewUser ? [
          { label: t('common.email'),         value: viewUser.email ?? '—' },
          { label: t('users.colRole'),         value: roleLabel(viewUser.role) },
          { label: t('users.fieldMinistry'),   value: viewUser.ministry_name ?? '—' },
          { label: t('users.fieldChurch'),     value: viewUser.church_name ?? '—' }
        ] : []}
      />
    </div>
  )
}

export const Route = createFileRoute('/superadmin/users')({
  component: SuperAdminUsuarios
})
