import { createBrowserRouter } from "react-router-dom";
import Login from "../features/auth/pages/Login.jsx";
import Register from "../features/auth/pages/Register.jsx";
import ForgotPassword from "../features/auth/pages/ForgotPassword.jsx";
import ResetPassword from "../features/auth/pages/ResetPassword.jsx";
import Privacy from "../features/legal/Privacy.jsx";
import Dashboard from "../features/chat/pages/Dashboard.jsx";
import Protected from "../features/auth/components/Protected.jsx";
import { Navigate } from "react-router-dom";


export const router = createBrowserRouter([
    {
        path: "/login",
        element: <Login />,
    },

    {
        path: "/register",
        element: <Register />,
    },

    {
        path: "/forgot-password",
        element: <ForgotPassword />,
    },

    {
        path: "/reset-password",
        element: <ResetPassword />,
    },

    {
        path: "/privacy",
        element: <Privacy />,
    },

    // {
    //     path: "/",
    //     element: <div>Home Page</div>,
    // },

    {
        // guests can see the home page; asking a question asks them to sign in
        path: "/",
        element: <Protected allowGuest>
            <Dashboard />
        </Protected>
    },

    // same app shell, different page in the main area
    ...["/library", "/images", "/discover", "/finance"].map((path) => ({
        path,
        element: <Protected>
            <Dashboard />
        </Protected>
    })),

    {
        path: "/dashboard",
        element: <Navigate to="/" replace />
    }
])