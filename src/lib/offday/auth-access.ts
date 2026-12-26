/**
 * Off Day login gate. By default visitors enter as guests and are not blocked on Google sign-in.
 * Set `NEXT_PUBLIC_OFFDAY_REQUIRE_LOGIN=1` to restore mandatory sign-in after the first drawing.
 */
export const OFFDAY_REQUIRE_MANDATORY_LOGIN =
  process.env.NEXT_PUBLIC_OFFDAY_REQUIRE_LOGIN === "1";

export const OFFDAY_BYPASS_MANDATORY_LOGIN = !OFFDAY_REQUIRE_MANDATORY_LOGIN;