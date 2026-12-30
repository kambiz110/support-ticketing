import { useState } from 'react'
import { useSelector } from 'react-redux'
import {
  useChangePasswordMutation,
  useGetTeamsQuery,
  useGetUserSkillsQuery,
  useMeQuery,
} from '../../app/api'
import { selectRoles } from '../auth/authSlice'
import { Modal, Field, InfoAlert, Spinner } from '../../components/ui'
import { Icon } from '../../components/icons'
import { initialsOf } from '../../lib/format'
import { describeApiError, logApiError } from '../../lib/apiError'
import { ROLE_LABELS } from '../../lib/statusMaps'

// Skills and teams are staff-only endpoints on the API, so requesters never call them.
const STAFF = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert', 'Auditor']

export default function ProfileModal({ onClose }) {
  const sessionUser = useSelector((state) => state.auth.user)
  const roles = useSelector(selectRoles)
  const isStaff = roles.some((role) => STAFF.includes(role))
  const [tab, setTab] = useState('info')

  const userId = sessionUser?.id
  const { data: me, isLoading } = useMeQuery()
  const { data: userSkills, isLoading: skillsLoading } = useGetUserSkillsQuery(userId, {
    skip: !isStaff || !userId,
  })
  const { data: teams, isLoading: teamsLoading } = useGetTeamsQuery(false, { skip: !isStaff })

  // /auth/me is fresher than the session snapshot, so it wins when both have a field.
  const profile = { ...sessionUser, ...(me ?? {}) }
  const profileRoles = profile.roles ?? roles
  const skills = userSkills ?? []
  const myTeams = (teams ?? [])
    .filter((team) => (team.members ?? []).some((member) => member.isActive && member.userId === userId))
    .map((team) => ({
      id: team.id,
      name: team.name,
      isLeader: (team.members ?? []).some(
        (member) => member.isActive && member.userId === userId && member.isLeader,
      ),
    }))

  return (
    <Modal
      title="پروفایل کاربری"
      subtitle="مشخصات، مهارت‌ها، گروه‌ها و تغییر رمز عبور"
      icon="user"
      size="lg"
      onClose={onClose}
    >
      <div className="profile" style={{ marginBottom: 18 }}>
        <span className="avatar avatar-lg" aria-hidden="true">{initialsOf(profile.fullName)}</span>
        <div className="profile-meta">
          <div className="profile-name">{profile.fullName ?? 'کاربر سامانه'}</div>
          <div className="small muted" dir="ltr">@{profile.userName ?? '—'}</div>
          <div className="profile-chips">
            <span className={`badge badge-${profile.isActive === false ? 'warning' : 'success'}`}>
              {profile.isActive === false ? 'غیرفعال' : 'فعال'}
            </span>
            {profileRoles.length === 0 ? (
              <span className="chip chip-muted"><Icon name="shield" size={15} />بدون نقش</span>
            ) : (
              profileRoles.map((role) => (
                <span key={role} className="chip chip-tertiary">
                  <Icon name="shield" size={15} />
                  {ROLE_LABELS[role] ?? role}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="بخش‌های پروفایل">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'info'}
          className={`tab${tab === 'info' ? ' active' : ''}`}
          onClick={() => setTab('info')}
        >
          اطلاعات و مهارت‌ها
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'password'}
          className={`tab${tab === 'password' ? ' active' : ''}`}
          onClick={() => setTab('password')}
        >
          تغییر رمز عبور
        </button>
      </div>

      {tab === 'info' ? (
        <div className="grid" style={{ gap: 16 }}>
          {isLoading ? (
            <Spinner />
          ) : (
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label"><Icon name="user" size={15} />نام کاربری</span>
                <span className="detail-value" dir="ltr">{profile.userName ?? '—'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label"><Icon name="mail" size={15} />نشانی ایمیل</span>
                <span className="detail-value" dir="ltr">{profile.email ?? '—'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label"><Icon name="building" size={15} />واحد سازمانی</span>
                <span className="detail-value">{profile.organizationalUnitName ?? 'بدون واحد'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label"><Icon name="briefcase" size={15} />جایگاه شغلی</span>
                <span className="detail-value">{profile.positionName ?? 'بدون جایگاه'}</span>
              </div>
            </div>
          )}

          {isStaff ? (
            <>
              <section className="form-section" style={{ marginBottom: 0 }}>
                <div className="form-section-head">
                  <span className="form-section-icon" aria-hidden="true"><Icon name="star" size={18} /></span>
                  <div>
                    <h3>مهارت‌های من</h3>
                    <p className="small muted">سطح تسلط از ۱ تا ۵.</p>
                  </div>
                </div>
                {skillsLoading ? (
                  <div className="muted">در حال بارگذاری…</div>
                ) : skills.length === 0 ? (
                  <div className="empty">هنوز مهارتی برای شما ثبت نشده است.</div>
                ) : (
                  <div className="grid" style={{ gap: 8 }}>
                    {skills.map((skill) => (
                      <div key={skill.id} className="skill-row">
                        <span className="skill-row-name">
                          <Icon name="star" size={16} />
                          {skill.skillName}
                        </span>
                        <span className="level-meter" aria-label={`سطح ${skill.level} از ۵`}>
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <span key={lvl} className={`level-bar${skill.level >= lvl ? ' on' : ''}`} />
                          ))}
                        </span>
                        <span className="level-value">سطح {skill.level}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="form-section" style={{ marginBottom: 0 }}>
                <div className="form-section-head">
                  <span className="form-section-icon" aria-hidden="true"><Icon name="users" size={18} /></span>
                  <div>
                    <h3>گروه‌های تخصصی من</h3>
                    <p className="small muted">گروه‌هایی از اداره که در آن‌ها عضویت فعال دارید.</p>
                  </div>
                </div>
                {teamsLoading ? (
                  <div className="muted">در حال بارگذاری…</div>
                ) : myTeams.length === 0 ? (
                  <div className="empty">شما در هیچ گروه تخصصی فعالی عضو نیستید.</div>
                ) : (
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    {myTeams.map((team) => (
                      <span key={team.id} className={`chip ${team.isLeader ? 'chip-primary' : 'chip-tertiary'}`}>
                        <Icon name={team.isLeader ? 'shield' : 'users'} size={15} />
                        {team.name}
                        {team.isLeader ? ' — سرگروه' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <InfoAlert>
              مهارت‌ها و گروه‌های تخصصی برای کارشناسان و مدیران نمایش داده می‌شود.
            </InfoAlert>
          )}
        </div>
      ) : (
        <ChangePasswordForm />
      )}
    </Modal>
  )
}

function passwordPolicyError(newPassword) {
  if (newPassword.length < 8) return 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.'
  if (!/[a-z]/.test(newPassword)) return 'رمز عبور جدید باید شامل حرف کوچک انگلیسی باشد.'
  if (!/[A-Z]/.test(newPassword)) return 'رمز عبور جدید باید شامل حرف بزرگ انگلیسی باشد.'
  if (!/\d/.test(newPassword)) return 'رمز عبور جدید باید شامل رقم باشد.'
  return ''
}

function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [changePassword, { isLoading }] = useChangePasswordMutation()

  const policyError = newPassword ? passwordPolicyError(newPassword) : ''
  const sameAsCurrent = Boolean(newPassword) && newPassword === currentPassword
  const mismatch = Boolean(confirmPassword) && confirmPassword !== newPassword
  const invalid = !currentPassword || !newPassword || !confirmPassword || Boolean(policyError) || sameAsCurrent || mismatch

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (invalid) return

    try {
      await changePassword({ currentPassword, newPassword }).unwrap()
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSuccess('رمز عبور با موفقیت تغییر کرد. از این پس با رمز جدید وارد شوید.')
    } catch (err) {
      logApiError('profile', err, { method: 'POST', url: '/api/v1/auth/change-password' })
      setError(describeApiError(err, 'تغییر رمز عبور انجام نشد.'))
    }
  }

  return (
    <form onSubmit={submit}>
      {error ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      ) : null}
      {success ? (
        <div style={{ marginBottom: 14 }}>
          <InfoAlert>{success}</InfoAlert>
        </div>
      ) : null}

      <div className="form-section">
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true"><Icon name="lock" size={18} /></span>
          <div>
            <h3>تغییر رمز عبور</h3>
            <p className="small muted">برای امنیت حساب، رمز فعلی را وارد کنید و رمز جدید را دو بار بنویسید.</p>
          </div>
        </div>

        <Field label="رمز عبور فعلی" icon="key">
          <input
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
            dir="ltr"
            required
          />
        </Field>

        <Field
          label="رمز عبور جدید"
          icon="lock"
          hint="حداقل ۸ کاراکتر، شامل حرف بزرگ، حرف کوچک و رقم."
        >
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
            dir="ltr"
            required
          />
        </Field>

        <Field label="تکرار رمز عبور جدید" icon="lock">
          <input
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            dir="ltr"
            required
          />
        </Field>

        {policyError ? (
          <p className="small" style={{ color: 'var(--danger, #ba1a1a)', marginBottom: 8 }}>{policyError}</p>
        ) : null}
        {sameAsCurrent ? (
          <p className="small" style={{ color: 'var(--danger, #ba1a1a)', marginBottom: 8 }}>
            رمز جدید باید با رمز فعلی متفاوت باشد.
          </p>
        ) : null}
        {mismatch ? (
          <p className="small" style={{ color: 'var(--danger, #ba1a1a)', marginBottom: 8 }}>
            تکرار رمز عبور جدید با آن یکسان نیست.
          </p>
        ) : null}
      </div>

      <div className="modal-actions">
        <span className="small muted">پس از تغییر، ورود بعدی با رمز جدید انجام می‌شود.</span>
        <button type="submit" className="btn" disabled={invalid || isLoading}>
          {isLoading ? 'در حال تغییر رمز…' : 'تغییر رمز عبور'}
        </button>
      </div>
    </form>
  )
}
