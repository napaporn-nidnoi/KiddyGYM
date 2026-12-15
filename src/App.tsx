import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { FirestoreErrorBoundary } from './components/common/FirestoreErrorBoundary';
import { AuthProvider } from './contexts/AuthContext';
import { PrototypeAppProvider } from './contexts/PrototypeAppContext';
import { AppRoutes } from './routes/AppRoutes';

export default function App() {
  return (
    <FirestoreErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <PrototypeAppProvider>
            <AppRoutes />
          </PrototypeAppProvider>
        </AuthProvider>
      </BrowserRouter>
    </FirestoreErrorBoundary>
  );
}
