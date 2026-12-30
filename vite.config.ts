import { defineConfig, type Plugin } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";

// The React server plugin leaves better-auth out of pre-bundling because it lists React as an
// optional peer. Its many small dependencies are then found one by one, and each find reloads the
// dev server. Putting it back lets Vite bundle it all before the first page loads.
const prebundleBetterAuth: Plugin = {
  name: "mitra:prebundle-better-auth",
  enforce: "post",
  apply: "serve",
  configEnvironment(name, environment) {
    const optimize = environment.optimizeDeps;
    if (name === "rsc" && optimize?.exclude) {
      optimize.exclude = optimize.exclude.filter((id) => id !== "better-auth");
      optimize.include = [...(optimize.include ?? []), "better-auth"];
    }
  },
};

export default defineConfig({
  // Sign-in only accepts the address in BETTER_AUTH_URL, which is port 3000.
  server: { port: 3000, strictPort: true },
  plugins: [
    vinext(),
    cloudflare({ viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] } }),
    prebundleBetterAuth,
  ],
});
