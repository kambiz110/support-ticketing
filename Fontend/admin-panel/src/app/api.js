import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { clearCredentials } from '../features/auth/authSlice'

// In production the frontend is served from a different port than the API, so the client calls
// the backend directly using VITE_API_TARGET (e.g. http://10.52.85.230:8070/api/v1).
// In development we keep the relative /api/v1 and let the Vite proxy forward it to the backend.
const isProd = import.meta.env.PROD
const apiTarget = import.meta.env.VITE_API_TARGET || ''
const baseUrl = isProd && apiTarget
  ? `${apiTarget.replace(/\/+$/, '')}/api/v1`
  : '/api/v1'

const baseQuery = fetchBaseQuery({
  baseUrl,
  prepareHeaders: (headers, { getState }) => {
    const token = getState().auth.token
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return headers
  },
})

// Every call is logged so the browser console shows the method, URL, status and the
// server payload. This is how a rejected save is traced to 400/403/404 or to a
// proxy failure instead of guessing from a generic "save failed" message.
const loggedBaseQuery = async (args, apiCtx, extraOptions) => {
  const isString = typeof args === 'string'
  const method = (isString ? 'GET' : args.method ?? 'GET').toUpperCase()
  const url = isString ? args : args.url
  const startedAt = performance.now()

  const result = await baseQuery(args, apiCtx, extraOptions)
  const duration = Math.round(performance.now() - startedAt)
  const status = result.error?.status ?? result.meta?.response?.status ?? 'unknown'

  if (result.error) {
    console.error(`[api] ${method} ${url} → ${status} (${duration}ms)`, {
      requestBody: isString ? undefined : args.body,
      response: result.error.data ?? result.error.error,
      hint: result.error.status === 'FETCH_ERROR'
        ? 'پروکسی Vite به بک‌اند نرسید: آدرس VITE_API_TARGET و لاگ [vite] را بررسی کنید.'
        : undefined,
    })
  } else if (import.meta.env.DEV) {
    console.info(`[api] ${method} ${url} → ${status} (${duration}ms)`)
  }

  return result
}

// A 401 means the session expired or was revoked: drop the token so the router returns to login.
const baseQueryWithReauth = async (args, apiCtx, extraOptions) => {
  const result = await loggedBaseQuery(args, apiCtx, extraOptions)
  if (result.error?.status === 401) {
    apiCtx.dispatch(clearCredentials())
  }
  return result
}

export const api = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['Request', 'Task', 'WorkLog', 'Catalog', 'Team', 'User', 'Summary', 'Position', 'UserSkill', 'OrgUnit', 'Role'],
  endpoints: (builder) => ({
    getCaptcha: builder.query({
      query: () => '/captcha',
    }),
    login: builder.mutation({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    register: builder.mutation({
      query: (body) => ({ url: '/auth/register', method: 'POST', body }),
    }),
    me: builder.query({
      query: () => '/auth/me',
      providesTags: ['User'],
    }),
    changePassword: builder.mutation({
      query: (body) => ({ url: '/auth/change-password', method: 'POST', body }),
    }),

    getSummary: builder.query({
      query: () => '/dashboard/summary',
      providesTags: ['Summary'],
    }),
    getCurrentActions: builder.query({
      query: (params = {}) => ({ url: '/current-actions', params }),
      providesTags: ['Summary'],
    }),
    getWorkload: builder.query({
      query: () => '/dashboard/workload',
      providesTags: ['Summary'],
    }),
    getRequestStats: builder.query({
      query: (params = {}) => ({
        url: '/reports/requests',
        params,
      }),
      providesTags: ['Summary'],
    }),
    getTaskEffortReport: builder.query({
      query: (params = {}) => ({
        url: '/reports/workload',
        params,
      }),
      providesTags: ['Summary'],
    }),
    getReportUsers: builder.query({
      query: () => '/reports/users',
      providesTags: ['User'],
    }),

    getRequests: builder.query({
      query: (params) => ({ url: '/service-requests', params }),
      providesTags: ['Request'],
    }),
    getRequest: builder.query({
      query: (id) => `/service-requests/${id}`,
      providesTags: ['Request'],
    }),
    createRequest: builder.mutation({
      query: (body) => ({ url: '/service-requests', method: 'POST', body }),
      invalidatesTags: ['Request', 'Summary'],
    }),
    assignRequest: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/service-requests/${id}/assign`, method: 'POST', body }),
      invalidatesTags: ['Request', 'Task', 'Summary'],
    }),
    changeRequestStatus: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/service-requests/${id}/status`, method: 'POST', body }),
      invalidatesTags: ['Request', 'Summary'],
    }),
    returnRequestToHigher: builder.mutation({
      query: ({ id, reason }) => ({
        url: `/service-requests/${id}/return-higher`,
        method: 'POST',
        params: { reason },
      }),
      invalidatesTags: ['Request', 'Task', 'Summary'],
    }),
    setRequestVisitDate: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/service-requests/${id}/visit-date`, method: 'POST', body }),
      invalidatesTags: ['Request', 'Summary'],
    }),
    acceptRequest: builder.mutation({
      query: (id) => ({ url: `/service-requests/${id}/accept`, method: 'POST' }),
      invalidatesTags: ['Request', 'Task', 'Summary'],
    }),
    addRequestComment: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/service-requests/${id}/comments`, method: 'POST', body }),
      invalidatesTags: ['Request'],
    }),

    getTasks: builder.query({
      query: (params) => ({ url: '/tasks', params }),
      providesTags: ['Task'],
    }),
    getTask: builder.query({
      query: (id) => `/tasks/${id}`,
      providesTags: ['Task'],
    }),
    createTask: builder.mutation({
      query: (body) => ({ url: '/tasks', method: 'POST', body }),
      invalidatesTags: ['Task', 'Summary'],
    }),
    updateTask: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/tasks/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Task', 'Summary'],
    }),
    assignTask: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/tasks/${id}/assignments`, method: 'POST', body }),
      invalidatesTags: ['Task', 'Summary'],
    }),
    removeTaskAssignment: builder.mutation({
      query: ({ id, assignmentId }) => ({
        url: `/tasks/${id}/assignments/${assignmentId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Task', 'Summary'],
    }),
    changeTaskStatus: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/tasks/${id}/status`, method: 'POST', body }),
      invalidatesTags: ['Task', 'Summary'],
    }),
    returnTaskToHigher: builder.mutation({
      query: ({ id, reason }) => ({
        url: `/tasks/${id}/return-higher`,
        method: 'POST',
        body: { reason },
      }),
      invalidatesTags: ['Task', 'Request', 'WorkLog', 'Summary'],
    }),
    resumeTask: builder.mutation({
      query: ({ id, note }) => ({
        url: `/tasks/${id}/resume`,
        method: 'POST',
        body: { note: note || null },
      }),
      invalidatesTags: ['Task', 'Request', 'WorkLog', 'Summary'],
    }),
    setTaskProgress: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/tasks/${id}/progress`, method: 'POST', body }),
      invalidatesTags: ['Task', 'Summary'],
    }),

    getWorkLogs: builder.query({
      query: (params) => ({ url: '/work-logs', params }),
      providesTags: ['WorkLog'],
    }),
    createWorkLog: builder.mutation({
      query: (body) => ({ url: '/work-logs', method: 'POST', body }),
      invalidatesTags: ['WorkLog', 'Task', 'Request', 'Summary'],
    }),
    approveWorkLog: builder.mutation({
      query: (id) => ({ url: `/work-logs/${id}/approve`, method: 'POST' }),
      invalidatesTags: ['WorkLog', 'Task', 'Request', 'Summary'],
    }),
    rejectWorkLog: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/work-logs/${id}/reject`, method: 'POST', body }),
      invalidatesTags: ['WorkLog', 'Task', 'Request', 'Summary'],
    }),

    getCategories: builder.query({
      query: (params) => ({ url: '/service-categories', params }),
      providesTags: ['Catalog'],
    }),
    getTypes: builder.query({
      query: (params) => ({ url: '/service-types', params }),
      providesTags: ['Catalog'],
    }),
    createCategory: builder.mutation({
      query: (body) => ({ url: '/service-categories', method: 'POST', body }),
      invalidatesTags: ['Catalog'],
    }),
    updateCategory: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/service-categories/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Catalog'],
    }),
    deleteCategory: builder.mutation({
      query: (id) => ({ url: `/service-categories/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Catalog'],
    }),
    createServiceType: builder.mutation({
      query: (body) => ({ url: '/service-types', method: 'POST', body }),
      invalidatesTags: ['Catalog'],
    }),
    updateServiceType: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/service-types/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Catalog'],
    }),
    deleteServiceType: builder.mutation({
      query: (id) => ({ url: `/service-types/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Catalog'],
    }),
    getTeams: builder.query({
      query: (params) => ({ url: '/teams', params }),
      providesTags: ['Team'],
    }),
    getTeam: builder.query({
      query: (id) => `/teams/${id}`,
      providesTags: ['Team'],
    }),
    createTeam: builder.mutation({
      query: (body) => ({ url: '/teams', method: 'POST', body }),
      invalidatesTags: ['Team'],
    }),
    updateTeam: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/teams/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Team'],
    }),
    deleteTeam: builder.mutation({
      query: (id) => ({ url: `/teams/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Team'],
    }),
    addTeamMember: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/teams/${id}/members`, method: 'POST', body }),
      invalidatesTags: ['Team'],
    }),
    removeTeamMember: builder.mutation({
      query: ({ id, memberId }) => ({ url: `/teams/${id}/members/${memberId}`, method: 'DELETE' }),
      invalidatesTags: ['Team'],
    }),
    getUnits: builder.query({
      query: (includeInactive) => ({ url: '/organizational-units', params: { includeInactive } }),
      providesTags: ['OrgUnit'],
    }),
    // Anonymous list used by the public registration form (registration runs before login).
    getPublicOrganizationalUnits: builder.query({
      query: () => '/public/organizational-units',
    }),
    createOrgUnit: builder.mutation({
      query: (body) => ({ url: '/organizational-units', method: 'POST', body }),
      invalidatesTags: ['OrgUnit'],
    }),
    updateOrgUnit: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/organizational-units/${id}`, method: 'PUT', body }),
      invalidatesTags: ['OrgUnit'],
    }),
    deleteOrgUnit: builder.mutation({
      query: (id) => ({ url: `/organizational-units/${id}`, method: 'DELETE' }),
      invalidatesTags: ['OrgUnit'],
    }),
    getUsers: builder.query({
      query: (params) => ({ url: '/users', params }),
      providesTags: ['User'],
    }),
    getUser: builder.query({
      query: (id) => `/users/${id}`,
      providesTags: ['User'],
    }),
    createUser: builder.mutation({
      query: (body) => ({ url: '/users', method: 'POST', body }),
      invalidatesTags: ['User'],
    }),
    updateUser: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/users/${id}`, method: 'PUT', body }),
      invalidatesTags: ['User', 'Role'],
    }),
    deleteUser: builder.mutation({
      query: (id) => ({ url: `/users/${id}`, method: 'DELETE' }),
      invalidatesTags: ['User', 'Role'],
    }),
    resetUserPassword: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/users/${id}/reset-password`, method: 'POST', body }),
      invalidatesTags: ['User'],
    }),

    // ---- Positions ----
    getPositions: builder.query({
      query: (includeInactive) => ({ url: '/positions', params: { includeInactive } }),
      providesTags: ['Position'],
    }),
    createPosition: builder.mutation({
      query: (body) => ({ url: '/positions', method: 'POST', body }),
      invalidatesTags: ['Position'],
    }),
    updatePosition: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/positions/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Position'],
    }),
    deletePosition: builder.mutation({
      query: (id) => ({ url: `/positions/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Position'],
    }),

    // ---- Skills ----
    getSkills: builder.query({
      query: (includeInactive) => ({ url: '/skills', params: { includeInactive } }),
      providesTags: ['Catalog'],
    }),
    createSkill: builder.mutation({
      query: (body) => ({ url: '/skills', method: 'POST', body }),
      invalidatesTags: ['Catalog'],
    }),
    updateSkill: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/skills/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Catalog'],
    }),
    deleteSkill: builder.mutation({
      query: (id) => ({ url: `/skills/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Catalog'],
    }),

    // ---- User Skills ----
    getUserSkills: builder.query({
      query: (userId) => `/users/${userId}/skills`,
      providesTags: ['UserSkill'],
    }),
    assignUserSkill: builder.mutation({
      query: ({ userId, ...body }) => ({ url: `/users/${userId}/skills`, method: 'POST', body }),
      invalidatesTags: ['UserSkill'],
    }),
    updateUserSkillLevel: builder.mutation({
      query: ({ userId, skillId, level }) => ({
        url: `/users/${userId}/skills/${skillId}`,
        method: 'PUT',
        body: { level },
      }),
      invalidatesTags: ['UserSkill'],
    }),
    removeUserSkill: builder.mutation({
      query: ({ userId, skillId }) => ({
        url: `/users/${userId}/skills/${skillId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['UserSkill'],
    }),

    // ---- Roles ----
    getRoles: builder.query({
      query: () => '/roles',
      providesTags: ['Role'],
    }),
    addRoleMember: builder.mutation({
      query: ({ role, userId }) => ({ url: `/roles/${role}/users/${userId}`, method: 'POST' }),
      invalidatesTags: ['Role', 'User'],
    }),
    removeRoleMember: builder.mutation({
      query: ({ role, userId }) => ({ url: `/roles/${role}/users/${userId}`, method: 'DELETE' }),
      invalidatesTags: ['Role', 'User'],
    }),
  }),
})

export const {
  useGetCaptchaQuery,
  useLoginMutation,
  useRegisterMutation,
  useMeQuery,
  useChangePasswordMutation,
  useGetSummaryQuery,
  useGetCurrentActionsQuery,
  useGetWorkloadQuery,
  useGetRequestStatsQuery,
  useGetTaskEffortReportQuery,
  useGetReportUsersQuery,
  useGetRequestsQuery,
  useGetRequestQuery,
  useCreateRequestMutation,
  useAssignRequestMutation,
  useChangeRequestStatusMutation,
  useReturnRequestToHigherMutation,
  useSetRequestVisitDateMutation,
  useAcceptRequestMutation,
  useAddRequestCommentMutation,
  useGetTasksQuery,
  useGetTaskQuery,
  useCreateTaskMutation,
  useAssignTaskMutation,
  useRemoveTaskAssignmentMutation,
  useChangeTaskStatusMutation,
  useReturnTaskToHigherMutation,
  useResumeTaskMutation,
  useSetTaskProgressMutation,
  useGetWorkLogsQuery,
  useCreateWorkLogMutation,
  useApproveWorkLogMutation,
  useRejectWorkLogMutation,
  useGetCategoriesQuery,
  useGetTypesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useCreateServiceTypeMutation,
  useUpdateServiceTypeMutation,
  useDeleteServiceTypeMutation,
  useGetTeamsQuery,
  useGetTeamQuery,
  useCreateTeamMutation,
  useUpdateTeamMutation,
  useDeleteTeamMutation,
  useAddTeamMemberMutation,
  useRemoveTeamMemberMutation,
  useGetUnitsQuery,
  useGetPublicOrganizationalUnitsQuery,
  useCreateOrgUnitMutation,
  useUpdateOrgUnitMutation,
  useDeleteOrgUnitMutation,
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useResetUserPasswordMutation,
  useGetPositionsQuery,
  useCreatePositionMutation,
  useUpdatePositionMutation,
  useDeletePositionMutation,
  useGetSkillsQuery,
  useCreateSkillMutation,
  useUpdateSkillMutation,
  useDeleteSkillMutation,
  useGetUserQuery,
  useGetUserSkillsQuery,
  useAssignUserSkillMutation,
  useUpdateUserSkillLevelMutation,
  useRemoveUserSkillMutation,
  useGetRolesQuery,
  useAddRoleMemberMutation,
  useRemoveRoleMemberMutation,
} = api
