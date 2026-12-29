import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { DEFAULT_ROLE, isRole, ROLE_COOKIE, type Role } from "@/domain/roles.ts";

/**
 * Reads the demo workspace choice. It is a display preference only: identity
 * stays with Hercules Auth and the cookie grants nothing on the server.
 */
export const readDemoRole = createIsomorphicFn()
  .server((): Role => {
    const v = getCookie(ROLE_COOKIE);
    return isRole(v) ? v : DEFAULT_ROLE;
  })
  .client((): Role => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${ROLE_COOKIE}=([^;]+)`));
    const v = match?.[1];
    return isRole(v) ? v : DEFAULT_ROLE;
  });
