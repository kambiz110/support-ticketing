import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { clearCredentials } from '../features/auth/authSlice'

const baseQuery = fetchBaseQuery({
  baseUrl: '/api/v1',
  prepareHeaders: (headers, { getState }) => {
    const token = getState().auth.token
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return headers
  },
})

// A 401 means the session expired or was revoked: drop the token so the router returns to login.
const baseQueryWithReauth = async (args, apiCtx, extraOptions) => {
  const result = await baseQuery(args, apiCtx, extraOptions)
  if (result.error?.status === 401) {
    apiCtx.dispatch(clearCredentials())
  }
  return result
}

export const api = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['Request', 'Task', 'WorkLog', 'Catalog', 'Team', 'User', 'Summary'],
  endpoints: (builder) => ({
    login: builder.mutation({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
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
    getWorkload: builder.query({
      query: () => '/dashboard/workload',
      providesTags: ['Summary'],
    }),
    getRequestStats: builder.query({
      query: ({ fromDate, toDate } = {}) => ({
        url: '/reports/requests',
        params: { fromDate, toDate },
      }),
      providesTags: ['Summary'],
    }),
    getTaskEffortReport: builder.query({
      query: () => '/reports/workload',
      providesTags: ['Summary'],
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
      invalidatesTags: ['Request', 'Summary'],
    }),
    changeRequestStatus: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/service-requests/${id}/status`, method: 'POST', body }),
      invalidatesTags: ['Request', 'Summary'],
    }),
    acceptRequest: builder.mutation({
      query: (id) => ({ url: `/service-requests/${id}/accept`, method: 'POST' }),
      invalidatesTags: ['Request'],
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
      invalidatesTags: ['Task'],
    }),
    assignTask: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/tasks/${id}/assignments`, method: 'POST', body }),
      invalidatesTags: ['Task', 'Summary'],
    }),
    changeTaskStatus: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/tasks/${id}/status`, method: 'POST', body }),
      invalidatesTags: ['Task', 'Summary'],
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
      invalidatesTags: ['WorkLog', 'Task', 'Summary'],
    }),
    approveWorkLog: builder.mutation({
      query: (id) => ({ url: `/work-logs/${id}/approve`, method: 'POST' }),
      invalidatesTags: ['WorkLog', 'Task', 'Summary'],
    }),
    rejectWorkLog: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/work-logs/${id}/reject`, method: 'POST', body }),
      invalidatesTags: ['WorkLog', 'Task', 'Summary'],
    }),

    getCategories: builder.query({
      query: (params) => ({ url: '/service-categories', params }),
      providesTags: ['Catalog'],
    }),
    getTypes: builder.query({
      query: (params) => ({ url: '/service-types', params }),
      providesTags: ['Catalog'],
    }),
    getTeams: builder.query({
      query: (params) => ({ url: '/teams', params }),
      providesTags: ['Team'],
    }),
    getUnits: builder.query({
      query: () => '/organizational-units',
      providesTags: ['Team'],
    }),
    getUsers: builder.query({
      query: (params) => ({ url: '/users', params }),
      providesTags: ['User'],
    }),
  }),
})

export const {
  useLoginMutation,
  useMeQuery,
  useGetSummaryQuery,
  useGetWorkloadQuery,
  useGetRequestStatsQuery,
  useGetTaskEffortReportQuery,
  useGetRequestsQuery,
  useGetRequestQuery,
  useCreateRequestMutation,
  useAssignRequestMutation,
  useChangeRequestStatusMutation,
  useAcceptRequestMutation,
  useAddRequestCommentMutation,
  useGetTasksQuery,
  useGetTaskQuery,
  useCreateTaskMutation,
  useAssignTaskMutation,
  useChangeTaskStatusMutation,
  useSetTaskProgressMutation,
  useGetWorkLogsQuery,
  useCreateWorkLogMutation,
  useApproveWorkLogMutation,
  useRejectWorkLogMutation,
  useGetCategoriesQuery,
  useGetTypesQuery,
  useGetTeamsQuery,
  useGetUnitsQuery,
  useGetUsersQuery,
} = api
