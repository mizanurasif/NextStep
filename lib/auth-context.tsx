import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { onIdTokenChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

type AuthState = {
    user: User | null;
    // What to call them: their name, or the part of the email before the @ for accounts without one
    name: string;
    // True until Firebase has restored the saved session on app start
    initializing: boolean;
};

const SIGNED_OUT = { user: null, name: "" };

const AuthContext = createContext<AuthState>({ ...SIGNED_OUT, initializing: true });

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [state, setState] = useState<AuthState>({ ...SIGNED_OUT, initializing: true });

    // Fires once with the restored session, then again on every sign-in or sign-out.
    // Unlike onAuthStateChanged it also fires when the name is added, just after an account is created.
    // Firebase changes the same `user` object then, so the name is copied out for screens to notice
    useEffect(() => onIdTokenChanged(auth, (user) => {
        if (!user) return setState({ ...SIGNED_OUT, initializing: false });
        setState({ user, name: user.displayName || user.email?.split("@")[0] || "You", initializing: false });
    }), []);

    return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
