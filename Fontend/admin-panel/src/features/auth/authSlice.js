import { createSlice } from '@reduxjs/toolkit'

// The token is kept in sessionStorage: it disappears with the tab and is never written to disk by us,
// which limits exposure on shared machines compared with localStorage.
const STORAGE_KEY = 'itm.session'

function readSession() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

const saved = readSession()

const initialState = {
  token: saved?.token ?? null,
  user: saved?.user ?? null,
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action) {
      const { accessToken, user } = action.payload
      state.token = accessToken
      state.user = user
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token: accessToken, user }))
    },
    clearCredentials(state) {
      state.token = null
      state.user = null
      sessionStorage.removeItem(STORAGE_KEY)
    },
  },
})

export const { setCredentials, clearCredentials } = authSlice.actions
export default authSlice.reducer
export const selectIsAuthenticated = (state) => Boolean(state.auth.token)
export const selectRoles = (state) => state.auth.user?.roles ?? []
export const selectHasRole = (state, roles) => selectRoles(state).some((role) => roles.includes(role))
