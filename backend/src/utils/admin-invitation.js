import { config } from "../config.js";
import { HttpError, emailOk } from "./http.js";
import { resetEmailConfigured, sendAccountEmail } from "./password-reset.js";

export const invitationMailer = {
  prepare() {
    if (!resetEmailConfigured()) throw new HttpError(503, "Configure email delivery before sending invitations.");
    const base = config.adminInviteUrl || config.clientUrls[0];
    const url = URL.canParse(base) && new URL(base);
    const localOnly = url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (!url || (localOnly && config.isProd) || (url.protocol !== "https:" && !(localOnly && url.protocol === "http:"))) {
      throw new HttpError(503, "Set ADMIN_INVITE_URL to your public HTTPS site before sending invitations.");
    }
    return {
      async send(invites) {
        const results = [];
        for (let i = 0; i < invites.length; i += 5) {
          results.push(...await Promise.all(invites.slice(i, i + 5).map(async ({ email, token, existingCustomer }) => {
            const link = new URL("/admin/accept-invite", url.origin);
            const params = new URLSearchParams({ token });
            if (existingCustomer) params.set("customer", "1");
            link.hash = params.toString();
            const instruction = existingCustomer
              ? "Use your current GrosGo password to accept. Your orders and password will stay the same."
              : "Choose a password to activate your administrator account.";
            const text = [
              "You have been invited to manage GrosGo as an administrator.",
              instruction, link.href, "This private link works once and expires in 72 hours.",
              "If you were not expecting this invitation, ignore this email.",
            ].join("\n\n");
            try {
              if (!emailOk(email) || /[,;<>]/.test(email)) throw new Error("Invalid recipient");
              await invitationMailer.deliver(email, "Your GrosGo administrator invitation", text, { preferApi: true });
              return { email, sent: true, localOnly };
            } catch (error) {
              const status = Number.isInteger(error.status) ? error.status : null;
              const reason = status === 401 || status === 403 ? "Check email provider credentials and permissions."
                : status === 429 ? "Email sending limit reached. Try again later."
                : status ? "Email provider rejected the request (" + status + "). Check sender and recipient settings."
                : "Could not confirm sending. Check the email service connection.";
              return { email, sent: false, reason };
            }
          })));
        }
        return results;
      },
    };
  },
  deliver: sendAccountEmail,
};
