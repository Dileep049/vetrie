import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

interface UiState {
  sidebarCollapsed: boolean
  mobileMenuOpen: boolean
  globalSearchOpen: boolean
  /** Per-user mobile bottom nav item ids */
  bottomNavByUserId: Record<string, string[]>
}

const initialState: UiState = {
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  globalSearchOpen: false,
  bottomNavByUserId: {},
}

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleSidebar: (state) => {
      state.sidebarCollapsed = !state.sidebarCollapsed
    },
    setSidebarCollapsed: (state, action: PayloadAction<boolean>) => {
      state.sidebarCollapsed = action.payload
    },
    toggleMobileMenu: (state) => {
      state.mobileMenuOpen = !state.mobileMenuOpen
    },
    setMobileMenuOpen: (state, action: PayloadAction<boolean>) => {
      state.mobileMenuOpen = action.payload
    },
    setGlobalSearchOpen: (state, action: PayloadAction<boolean>) => {
      state.globalSearchOpen = action.payload
    },
    setUserBottomNav: (
      state,
      action: PayloadAction<{ userId: string; itemIds: string[] }>,
    ) => {
      state.bottomNavByUserId[action.payload.userId] = action.payload.itemIds
    },
    resetUserBottomNav: (state, action: PayloadAction<string>) => {
      delete state.bottomNavByUserId[action.payload]
    },
  },
})

export const {
  toggleSidebar,
  setSidebarCollapsed,
  toggleMobileMenu,
  setMobileMenuOpen,
  setGlobalSearchOpen,
  setUserBottomNav,
  resetUserBottomNav,
} = uiSlice.actions
export default uiSlice.reducer
