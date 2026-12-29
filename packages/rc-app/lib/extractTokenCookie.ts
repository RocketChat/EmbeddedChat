export const extractTokenCookie = (
    cookieHeader: string
): string | undefined => {
    const cookies = cookieHeader.split(";").map((cookie) => cookie.trim());
    let token: string | undefined;

    for (const cookie of cookies) {
        const [key, ...rest] = cookie.split("=");
        const value = rest.join("=");

        if (key.trim() === "ec-token" && value !== undefined) {
            token = decodeURIComponent(value);
            break;
        }
    }

    return token;
};
