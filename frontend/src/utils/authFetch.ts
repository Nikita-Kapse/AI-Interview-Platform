import { auth } from "@/firebase";

export const authFetch = async (url: string, options: any = {}) => {
    const user = auth.currentUser;
    const token = user ? await user.getIdToken() : null;

    const isFormData = options.body instanceof FormData;

    return fetch(url, {
        ...options,
        headers: {
            Authorization: token ? `Bearer ${token}` : "",
            ...(isFormData ? {} : { "Content-Type": "application/json" }),
            ...(options.headers || {}),
        },
    });
};
