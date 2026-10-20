// Dashboard adapter: public identifiers match wrangler.toml.
import worker, { type Env } from "../src/index";

export default {
  fetch(request: Request, env: Env) {
    return worker.fetch(request, {
      ...env,
      ACCESS_TEAM_DOMAIN: env.ACCESS_TEAM_DOMAIN || "odd-hat-efa1.cloudflareaccess.com",
      ACCESS_AUD: env.ACCESS_AUD || "e82bd3b9c133aac421586cbdb14db55ab65fb3c7ce7429e7e8d5aa817a223749",
    });
  },
};
