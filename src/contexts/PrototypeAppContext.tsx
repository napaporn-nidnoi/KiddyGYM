import React, { createContext, useCallback, useContext, useState } from 'react';
import type {
  Booking,
  Child,
  ChildDatasetSize,
  CreditBasket,
  EraFormat,
  Guardian,
  GymClass,
  UiViewState,
  UserRole,
} from '../types/domain';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface PrototypeAppContextValue {
  role: UserRole;
  setRole: (role: UserRole) => void;
  uiState: UiViewState;
  setUiState: (state: UiViewState) => void;
  childDatasetSize: ChildDatasetSize;
  setChildDatasetSize: (size: ChildDatasetSize) => void;
  eraFormat: EraFormat;
  setEraFormat: (era: EraFormat) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  childrenList: Child[];
  baskets: CreditBasket[];
  classes: GymClass[];
  bookings: Booking[];
  guardianProfile: Guardian;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  selectedClassForBooking: GymClass | null;
  openBookingModal: (gymClass: GymClass) => void;
  closeBookingModal: () => void;
}

const EMPTY_CHILDREN: Child[] = [];
const EMPTY_BASKETS: CreditBasket[] = [];
const EMPTY_CLASSES: GymClass[] = [];
const EMPTY_BOOKINGS: Booking[] = [];
const EMPTY_GUARDIAN_PROFILE: Guardian = {
  id: '',
  name: '',
  email: '',
  phone: '',
  status: 'Pending',
  childCount: 0,
  totalAvailableCredits: 0,
  joinedAt: '',
  avatarVariant: 'parent-a',
};

const PrototypeAppContext = createContext<PrototypeAppContextValue | null>(null);

export function PrototypeAppProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<UserRole>('parent');
  const [uiState, setUiState] = useState<UiViewState>('ready');
  const [childDatasetSize, setChildDatasetSize] = useState<ChildDatasetSize>(30);
  const [eraFormat, setEraFormat] = useState<EraFormat>('BE');
  const [searchQuery, setSearchQuery] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [selectedClassForBooking, setSelectedClassForBooking] = useState<GymClass | null>(null);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const openBookingModal = useCallback((gymClass: GymClass) => {
    setSelectedClassForBooking(gymClass);
  }, []);

  const closeBookingModal = useCallback(() => {
    setSelectedClassForBooking(null);
  }, []);

  const value: PrototypeAppContextValue = {
    role,
    setRole,
    uiState,
    setUiState,
    childDatasetSize,
    setChildDatasetSize,
    eraFormat,
    setEraFormat,
    searchQuery,
    setSearchQuery,
    childrenList: EMPTY_CHILDREN,
    baskets: EMPTY_BASKETS,
    classes: EMPTY_CLASSES,
    bookings: EMPTY_BOOKINGS,
    guardianProfile: EMPTY_GUARDIAN_PROFILE,
    toasts,
    pushToast,
    dismissToast,
    selectedClassForBooking,
    openBookingModal,
    closeBookingModal,
  };

  return (
    <PrototypeAppContext.Provider value={value}>
      {children}
    </PrototypeAppContext.Provider>
  );
}

export function usePrototypeApp() {
  const ctx = useContext(PrototypeAppContext);
  if (!ctx) {
    throw new Error('usePrototypeApp must be used inside PrototypeAppProvider');
  }
  return ctx;
}
