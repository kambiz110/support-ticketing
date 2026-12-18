import { useMemo, useState } from 'react'
import {
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useCreateServiceTypeMutation,
  useUpdateServiceTypeMutation,
  useDeleteServiceTypeMutation,
  useGetTeamsQuery,
} from '../../app/api'
import { Card, Field, Modal, Snackbar, Stat } from '../../components/ui'
import { Icon } from '../../components/icons'
import { describeApiError } from '../../lib/apiError'

export default function ServiceCatalogPage() {
  const [includeInactive, setIncludeInactive] = useState(false)
  const [selectedCategoryId, setSelectedCategoryId] = useState(null)
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [typeModalOpen, setTypeModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [editingType, setEditingType] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busyKey, setBusyKey] = useState(null)
  const [categoryFormError, setCategoryFormError] = useState('')
  const [typeFormError, setTypeFormError] = useState('')
  const [toast, setToast] = useState(null)

  // Fetch the full catalog once and filter client-side so the switch toggles instantly
  // without refetching, while the request form still asks for active-only rows.
  const { data: categories, isLoading: loadingCategories, error: loadError } = useGetCategoriesQuery({
    includeTypes: true,
    includeInactiveTypes: true,
  })
  const { data: teams } = useGetTeamsQuery({ includeInactive: false })

  const [createCategory] = useCreateCategoryMutation()
  const [updateCategory] = useUpdateCategoryMutation()
  const [deleteCategory] = useDeleteCategoryMutation()
  const [createType] = useCreateServiceTypeMutation()
  const [updateType] = useUpdateServiceTypeMutation()
  const [deleteType] = useDeleteServiceTypeMutation()

  const allCategories = useMemo(() => categories ?? [], [categories])

  const visibleCategories = useMemo(
    () => (includeInactive ? allCategories : allCategories.filter((c) => c.isActive)),
    [allCategories, includeInactive],
  )

  const selectedCategory =
    visibleCategories.find((c) => c.id === selectedCategoryId) ?? visibleCategories[0] ?? null

  const visibleTypes = useMemo(() => {
    const types = selectedCategory?.types ?? []
    return includeInactive ? types : types.filter((t) => t.isActive)
  }, [selectedCategory, includeInactive])

  const stats = useMemo(() => {
    const allTypes = allCategories.flatMap((c) => c.types ?? [])
    const activeCategories = allCategories.filter((c) => c.isActive).length
    const activeTypes = allTypes.filter((t) => t.isActive).length
    return {
      categories: allCategories.length,
      activeCategories,
      types: allTypes.length,
      activeTypes,
      withTeam: allTypes.filter((t) => t.defaultTeamId).length,
      inactive: allCategories.length - activeCategories + (allTypes.length - activeTypes),
    }
  }, [allCategories])

  const teamOptions = (teams ?? []).map((t) => ({ id: t.id, label: `${t.name} — ${t.code}` }))

  const openCreateCategory = () => {
    setEditingCategory(null)
    setCategoryFormError('')
    setCategoryModalOpen(true)
  }
  const openEditCategory = (category) => {
    setEditingCategory(category)
    setCategoryFormError('')
    setCategoryModalOpen(true)
  }
  const openCreateType = () => {
    setEditingType(null)
    setTypeFormError('')
    setTypeModalOpen(true)
  }
  const openEditType = (type) => {
    setEditingType(type)
    setTypeFormError('')
    setTypeModalOpen(true)
  }

  const handleSaveCategory = async (payload) => {
    setSaving(true)
    setCategoryFormError('')
    try {
      if (editingCategory) {
        await updateCategory({ id: editingCategory.id, ...payload }).unwrap()
        setToast({ message: 'دسته‌بندی خدمت ویرایش شد.', tone: 'success' })
      } else {
        const created = await createCategory(payload).unwrap()
        if (created?.id) setSelectedCategoryId(created.id)
        setToast({ message: 'دسته‌بندی خدمت ایجاد شد.', tone: 'success' })
      }
      setCategoryModalOpen(false)
      setEditingCategory(null)
    } catch (err) {
      setCategoryFormError(describeApiError(err, 'ذخیره دسته‌بندی خدمت انجام نشد.'))
    } finally {
      setSaving(false)
    }
  }

  const handleSaveType = async (payload) => {
    setSaving(true)
    setTypeFormError('')
    try {
      if (editingType) {
        await updateType({ id: editingType.id, ...payload }).unwrap()
        setToast({ message: 'نوع خدمت ویرایش شد.', tone: 'success' })
      } else {
        await createType(payload).unwrap()
        setToast({ message: 'نوع خدمت ایجاد شد.', tone: 'success' })
      }
      setSelectedCategoryId(payload.serviceCategoryId)
      setTypeModalOpen(false)
      setEditingType(null)
    } catch (err) {
      setTypeFormError(describeApiError(err, 'ذخیره نوع خدمت انجام نشد.'))
    } finally {
      setSaving(false)
    }
  }

  const handleToggleCategory = async (category) => {
    setBusyKey(`category-${category.id}`)
    try {
      await updateCategory({
        id: category.id,
        name: category.name,
        code: category.code,
        description: category.description,
        sortOrder: category.sortOrder,
        isActive: !category.isActive,
      }).unwrap()
      setToast({
        message: category.isActive ? 'دسته‌بندی غیرفعال شد.' : 'دسته‌بندی فعال شد.',
        tone: 'success',
      })
    } catch (err) {
      setToast({ message: describeApiError(err, 'تغییر وضعیت دسته‌بندی انجام نشد.'), tone: 'error' })
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteCategory = async (category) => {
    if (!confirm(`دسته‌بندی «${category.name}» غیرفعال شود؟`)) return
    setBusyKey(`category-${category.id}`)
    try {
      await deleteCategory(category.id).unwrap()
      setToast({ message: 'دسته‌بندی خدمت غیرفعال شد.', tone: 'success' })
    } catch (err) {
      setToast({ message: describeApiError(err, 'غیرفعال‌سازی دسته‌بندی انجام نشد.'), tone: 'error' })
    } finally {
      setBusyKey(null)
    }
  }

  const handleToggleType = async (type) => {
    setBusyKey(`type-${type.id}`)
    try {
      await updateType({
        id: type.id,
        serviceCategoryId: type.serviceCategoryId,
        name: type.name,
        code: type.code,
        description: type.description,
        defaultTeamId: type.defaultTeamId,
        isActive: !type.isActive,
      }).unwrap()
      setToast({
        message: type.isActive ? 'نوع خدمت غیرفعال شد.' : 'نوع خدمت فعال شد.',
        tone: 'success',
      })
    } catch (err) {
      setToast({ message: describeApiError(err, 'تغییر وضعیت نوع خدمت انجام نشد.'), tone: 'error' })
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteType = async (type) => {
    if (!confirm(`نوع خدمت «${type.name}» غیرفعال شود؟`)) return
    setBusyKey(`type-${type.id}`)
    try {
      await deleteType(type.id).unwrap()
      setToast({ message: 'نوع خدمت غیرفعال شد.', tone: 'success' })
    } catch (err) {
      setToast({ message: describeApiError(err, 'غیرفعال‌سازی نوع خدمت انجام نشد.'), tone: 'error' })
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="grid">
      <div className="page-head">
        <div>
          <h1>کاتالوگ خدمات</h1>
          <p className="subtitle">
            دسته‌بندی‌ها و انواع خدمت فرم ثبت درخواست را مدیریت کنید. حذف به‌صورت غیرفعال‌سازی انجام می‌شود تا
            درخواست‌های قبلی دست‌نخورده بمانند.
          </p>
        </div>
        <div className="row">
          <span className="chip chip-primary">
            <Icon name="layers" size={15} />
            <span>{stats.categories} دسته‌بندی</span>
          </span>
          <span className="chip chip-tertiary">
            <Icon name="tag" size={15} />
            <span>{stats.types} نوع خدمت</span>
          </span>
          <button type="button" className="btn" onClick={openCreateCategory}>
            <Icon name="plus" size={18} />
            ایجاد دسته‌بندی
          </button>
        </div>
      </div>

      <div className="grid grid-4">
        <Stat label="دسته‌بندی فعال" value={stats.activeCategories} note={`از ${stats.categories} دسته‌بندی`} />
        <Stat label="انواع خدمت فعال" value={stats.activeTypes} note={`از ${stats.types} نوع خدمت`} />
        <Stat label="دارای تیم پیش‌فرض" value={stats.withTeam} note="انواع خدمت با تیم ارجاع مشخص" />
        <Stat label="موارد غیرفعال" value={stats.inactive} note="دسته‌بندی و نوع خدمت" />
      </div>

      {loadError ? (
        <div className="alert alert-error" role="alert">
          <Icon name="alert" size={18} />
          <span>{describeApiError(loadError, 'دریافت کاتالوگ خدمات انجام نشد.')}</span>
        </div>
      ) : null}

      <Card>
        <div className="card-head">
          <div className="row" style={{ gap: 8 }}>
            <span className="form-section-icon" aria-hidden="true">
              <Icon name="layers" size={18} />
            </span>
            <h2>دسته‌بندی‌های خدمت</h2>
          </div>

          <label className="switch">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>نمایش موارد غیرفعال</span>
          </label>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>دسته‌بندی</th>
                <th>کد</th>
                <th>ترتیب</th>
                <th>انواع خدمت</th>
                <th>وضعیت</th>
                <th style={{ textAlign: 'end' }}>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {loadingCategories ? (
                <tr>
                  <td colSpan="6" className="muted">
                    در حال بارگذاری…
                  </td>
                </tr>
              ) : visibleCategories.length === 0 ? (
                <tr>
                  <td colSpan="6" className="muted">
                    {includeInactive
                      ? 'هیچ دسته‌بندی خدمتی تعریف نشده است.'
                      : 'دسته‌بندی فعالی وجود ندارد؛ سوئیچ «نمایش موارد غیرفعال» را روشن کنید.'}
                  </td>
                </tr>
              ) : (
                visibleCategories.map((category) => {
                  const types = category.types ?? []
                  const activeCount = types.filter((t) => t.isActive).length
                  const inactiveCount = types.length - activeCount
                  const isSelected = selectedCategory?.id === category.id
                  const isBusy = busyKey === `category-${category.id}`
                  return (
                    <tr
                      key={category.id}
                      onClick={() => setSelectedCategoryId(category.id)}
                      style={{
                        cursor: 'pointer',
                        background: isSelected ? 'var(--surface-container-high)' : undefined,
                      }}
                    >
                      <td>
                        <div style={{ fontWeight: 600 }}>{category.name}</div>
                        {category.description ? (
                          <div className="small muted wrap">{category.description}</div>
                        ) : null}
                      </td>
                      <td>
                        <span className="chip chip-muted" dir="ltr">
                          <code className="small">{category.code}</code>
                        </span>
                      </td>
                      <td className="small muted">{category.sortOrder}</td>
                      <td>
                        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                          <span className="chip chip-primary">
                            <Icon name="tag" size={13} />
                            <span>{activeCount} فعال</span>
                          </span>
                          {inactiveCount > 0 ? (
                            <span className="chip chip-muted">{inactiveCount} غیرفعال</span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-${category.isActive ? 'success' : 'warning'}`}>
                          {category.isActive ? 'فعال' : 'غیرفعال'}
                        </span>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            onClick={() => setSelectedCategoryId(category.id)}
                            title="مدیریت انواع خدمت این دسته‌بندی"
                          >
                            <Icon name="tag" size={15} />
                            انواع
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            onClick={() => openEditCategory(category)}
                            title="ویرایش دسته‌بندی"
                            aria-label={`ویرایش ${category.name}`}
                          >
                            <Icon name="edit" size={17} />
                          </button>
                          {category.isActive ? (
                            <button
                              type="button"
                              className="icon-btn icon-btn-sm icon-btn-danger"
                              onClick={() => handleDeleteCategory(category)}
                              disabled={isBusy}
                              title="غیرفعال‌سازی دسته‌بندی"
                              aria-label={`غیرفعال‌سازی ${category.name}`}
                            >
                              <Icon name="trash" size={17} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="icon-btn icon-btn-sm"
                              onClick={() => handleToggleCategory(category)}
                              disabled={isBusy}
                              title="فعال‌سازی مجدد دسته‌بندی"
                              aria-label={`فعال‌سازی ${category.name}`}
                            >
                              <Icon name="refresh" size={17} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="card-head">
          <div className="row" style={{ gap: 8 }}>
            <span className="form-section-icon" aria-hidden="true">
              <Icon name="tag" size={18} />
            </span>
            <div>
              <h2 style={{ margin: 0 }}>
                انواع خدمت{selectedCategory ? ` — ${selectedCategory.name}` : ''}
              </h2>
              {selectedCategory ? (
                <p className="small muted" style={{ margin: 0 }}>
                  کد دسته‌بندی: <span dir="ltr">{selectedCategory.code}</span> · {visibleTypes.length} مورد
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            className="btn"
            onClick={openCreateType}
            disabled={!selectedCategory || !selectedCategory.isActive}
            title={
              selectedCategory && !selectedCategory.isActive
                ? 'ابتدا دسته‌بندی را فعال کنید'
                : 'افزودن نوع خدمت به دسته‌بندی انتخاب‌شده'
            }
          >
            <Icon name="plus" size={18} />
            ایجاد نوع خدمت
          </button>
        </div>

        {!selectedCategory ? (
          <div className="empty">یک دسته‌بندی را از جدول بالا انتخاب کنید تا انواع خدمت آن را مدیریت کنید.</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>نوع خدمت</th>
                  <th>کد</th>
                  <th>تیم پیش‌فرض</th>
                  <th>وضعیت</th>
                  <th style={{ textAlign: 'end' }}>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {visibleTypes.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="muted">
                      {(selectedCategory.types ?? []).length > 0
                        ? 'نوع خدمت فعالی در این دسته‌بندی نیست؛ سوئیچ «نمایش موارد غیرفعال» را روشن کنید.'
                        : 'برای این دسته‌بندی هنوز نوع خدمتی تعریف نشده است.'}
                    </td>
                  </tr>
                ) : (
                  visibleTypes.map((type) => {
                    const team = (teams ?? []).find((t) => t.id === type.defaultTeamId)
                    const isBusy = busyKey === `type-${type.id}`
                    return (
                      <tr key={type.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{type.name}</div>
                          {type.description ? (
                            <div className="small muted wrap">{type.description}</div>
                          ) : null}
                        </td>
                        <td>
                          <span className="chip chip-muted" dir="ltr">
                            <code className="small">{type.code}</code>
                          </span>
                        </td>
                        <td>
                          {team ? (
                            <span className="chip chip-tertiary">
                              <Icon name="teams" size={13} />
                              <span>{team.name}</span>
                            </span>
                          ) : (
                            <span className="small muted">تعیین‌نشده</span>
                          )}
                        </td>
                        <td>
                          <span className={`badge badge-${type.isActive ? 'success' : 'warning'}`}>
                            {type.isActive ? 'فعال' : 'غیرفعال'}
                          </span>
                        </td>
                        <td>
                          <div className="table-actions">
                            <button
                              type="button"
                              className="icon-btn icon-btn-sm"
                              onClick={() => openEditType(type)}
                              title="ویرایش نوع خدمت"
                              aria-label={`ویرایش ${type.name}`}
                            >
                              <Icon name="edit" size={17} />
                            </button>
                            {type.isActive ? (
                              <button
                                type="button"
                                className="icon-btn icon-btn-sm icon-btn-danger"
                                onClick={() => handleDeleteType(type)}
                                disabled={isBusy}
                                title="غیرفعال‌سازی نوع خدمت"
                                aria-label={`غیرفعال‌سازی ${type.name}`}
                              >
                                <Icon name="trash" size={17} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="icon-btn icon-btn-sm"
                                onClick={() => handleToggleType(type)}
                                disabled={isBusy}
                                title="فعال‌سازی مجدد نوع خدمت"
                                aria-label={`فعال‌سازی ${type.name}`}
                              >
                                <Icon name="refresh" size={17} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {categoryModalOpen && (
        <Modal
          title={editingCategory ? 'ویرایش دسته‌بندی خدمت' : 'ایجاد دسته‌بندی خدمت'}
          subtitle={
            editingCategory
              ? `ویرایش مشخصات «${editingCategory.name}»`
              : 'یک دسته‌بندی جدید برای سازمان‌دهی انواع خدمت تعریف کنید.'
          }
          icon={editingCategory ? 'edit' : 'layers'}
          onClose={() => setCategoryModalOpen(false)}
        >
          <CategoryForm
            key={editingCategory?.id ?? 'new-category'}
            editing={editingCategory}
            saving={saving}
            error={categoryFormError}
            onSave={handleSaveCategory}
            onCancel={() => setCategoryModalOpen(false)}
          />
        </Modal>
      )}

      {typeModalOpen && selectedCategory && (
        <Modal
          title={editingType ? 'ویرایش نوع خدمت' : 'ایجاد نوع خدمت'}
          subtitle={
            editingType
              ? `ویرایش مشخصات «${editingType.name}»`
              : `افزودن نوع خدمت جدید به دسته‌بندی «${selectedCategory.name}»`
          }
          icon={editingType ? 'edit' : 'tag'}
          onClose={() => setTypeModalOpen(false)}
        >
          <TypeForm
            key={editingType?.id ?? 'new-type'}
            editing={editingType}
            categories={allCategories}
            teams={teamOptions}
            defaultCategoryId={selectedCategory.id}
            saving={saving}
            error={typeFormError}
            onSave={handleSaveType}
            onCancel={() => setTypeModalOpen(false)}
          />
        </Modal>
      )}

      <Snackbar message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </div>
  )
}

const sectionCardStyle = {
  background: 'var(--surface-container-low)',
  border: '1px solid var(--outline-variant)',
  borderRadius: 'var(--shape-lg)',
  padding: '16px 18px',
  marginBottom: 16,
}

function CategoryForm({ editing, saving, error, onSave, onCancel }) {
  const [name, setName] = useState(editing?.name ?? '')
  const [code, setCode] = useState(editing?.code ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [sortOrder, setSortOrder] = useState(editing?.sortOrder ?? 0)
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)

  const invalid = !name.trim() || !code.trim()

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description.trim() || null,
      sortOrder: Number(sortOrder) || 0,
      isActive,
    })
  }

  return (
    <form onSubmit={submit}>
      {error ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      <section style={{ ...sectionCardStyle, marginBottom: 0 }}>
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="layers" size={18} />
          </span>
          <div>
            <h3>مشخصات دسته‌بندی</h3>
            <p className="small muted">نام، کد یکتا، ترتیب نمایش و شرح کوتاه دسته‌بندی خدمت</p>
          </div>
        </div>

        <div className="form-grid">
          <Field label="نام دسته‌بندی" icon="layers" hint="الزامی">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً پشتیبانی شبکه"
              maxLength={150}
              required
            />
          </Field>

          <Field label="کد دسته‌بندی" icon="badge" hint="الزامی و یکتا (مثلاً NET)">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="NET"
              dir="ltr"
              maxLength={30}
              required
            />
          </Field>

          <Field label="ترتیب نمایش" icon="grid" hint="عدد کوچک‌تر، بالاتر نمایش داده می‌شود">
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              min={0}
              dir="ltr"
            />
          </Field>

          <Field label="توضیحات" icon="info" hint="اختیاری">
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="توضیح کوتاه درباره این دسته‌بندی"
              maxLength={1000}
            />
          </Field>
        </div>
      </section>

      <div className="modal-actions">
        <label className="switch">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          <span className="switch-track" aria-hidden="true" />
          <span>فعال</span>
        </label>

        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={invalid || saving}>
            <Icon name={editing ? 'check' : 'plus'} size={18} />
            {saving ? 'در حال ذخیره…' : 'ذخیره'}
          </button>
        </div>
      </div>
    </form>
  )
}

function TypeForm({ editing, categories, teams, defaultCategoryId, saving, error, onSave, onCancel }) {
  const [serviceCategoryId, setServiceCategoryId] = useState(
    editing?.serviceCategoryId ?? defaultCategoryId ?? '',
  )
  const [name, setName] = useState(editing?.name ?? '')
  const [code, setCode] = useState(editing?.code ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [defaultTeamId, setDefaultTeamId] = useState(editing?.defaultTeamId ?? '')
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)

  const chosenCategory = categories.find((c) => c.id === serviceCategoryId)
  const blockedByInactiveCategory = Boolean(isActive && chosenCategory && !chosenCategory.isActive)
  const invalid = !name.trim() || !code.trim() || !serviceCategoryId || blockedByInactiveCategory

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({
      serviceCategoryId,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description.trim() || null,
      defaultTeamId: defaultTeamId || null,
      isActive,
    })
  }

  return (
    <form onSubmit={submit}>
      {error ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      {blockedByInactiveCategory ? (
        <div className="alert alert-info" role="status" style={{ marginBottom: 16 }}>
          <Icon name="info" size={18} />
          <span>
            دسته‌بندی انتخاب‌شده غیرفعال است؛ برای فعال‌سازی نوع خدمت، ابتدا دسته‌بندی را فعال کنید یا نوع را
            غیرفعال ذخیره کنید.
          </span>
        </div>
      ) : null}

      <section style={{ ...sectionCardStyle, marginBottom: 0 }}>
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="tag" size={18} />
          </span>
          <div>
            <h3>مشخصات نوع خدمت</h3>
            <p className="small muted">دسته‌بندی، نام، کد یکتا و تیم پیش‌فرض ارجاع این نوع خدمت</p>
          </div>
        </div>

        <div className="form-grid">
          <Field label="دسته‌بندی خدمت" icon="layers" hint="الزامی">
            <select
              value={serviceCategoryId}
              onChange={(e) => setServiceCategoryId(e.target.value)}
              required
            >
              <option value="">انتخاب دسته‌بندی…</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.isActive ? '' : ' (غیرفعال)'}
                </option>
              ))}
            </select>
          </Field>

          <Field label="نام نوع خدمت" icon="tag" hint="الزامی">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً نصب و پیکربندی سوئیچ"
              maxLength={150}
              required
            />
          </Field>

          <Field label="کد نوع خدمت" icon="badge" hint="الزامی و یکتا (مثلاً NET-SW)">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="NET-SW"
              dir="ltr"
              maxLength={30}
              required
            />
          </Field>

          <Field label="تیم پیش‌فرض" icon="teams" hint="اختیاری — برای ارجاع خودکار وظیفه">
            <select value={defaultTeamId ?? ''} onChange={(e) => setDefaultTeamId(e.target.value)}>
              <option value="">— بدون تیم پیش‌فرض</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="توضیحات" icon="info" hint="اختیاری">
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="توضیح کوتاه درباره این نوع خدمت"
              maxLength={1000}
            />
          </Field>
        </div>
      </section>

      <div className="modal-actions">
        <label className="switch">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          <span className="switch-track" aria-hidden="true" />
          <span>فعال</span>
        </label>

        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={invalid || saving}>
            <Icon name={editing ? 'check' : 'plus'} size={18} />
            {saving ? 'در حال ذخیره…' : 'ذخیره'}
          </button>
        </div>
      </div>
    </form>
  )
}
