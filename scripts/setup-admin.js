const fs = require("fs");
const path = require("path");
const readline = require("readline");
const bcrypt = require("bcrypt");

const envPath = path.resolve(__dirname, "..", ".env");

function updateEnv(contents, key, value) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const line = `${key}=${value}`;
  if (new RegExp(`^${escapedKey}=.*$`, "m").test(contents)) {
    return contents.replace(new RegExp(`^${escapedKey}=.*$`, "m"), line);
  }
  return `${contents.trimEnd()}${contents ? "\n" : ""}${line}\n`;
}

async function prompt(question, hidden = false) {
  if (!hidden) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise(resolve => rl.question(question, resolve));
    rl.close();
    return answer.trim();
  }

  return new Promise(resolve => {
    process.stdout.write(question);
    process.stdin.setEncoding("utf8");
    process.stdin.setRawMode?.(true);
    process.stdin.resume();
    let value = "";

    const finish = () => {
      process.stdin.setRawMode?.(false);
      process.stdin.pause();
      process.stdin.removeListener("data", onData);
      process.stdout.write("\n");
      resolve(value);
    };
    const onData = chunk => {
      if (chunk === "\r" || chunk === "\n" || chunk === "\u0004") finish();
      else if (chunk === "\u0003") process.exit(130);
      else if (chunk === "\u007f" || chunk === "\b") value = value.slice(0, -1);
      else {
        value += chunk;
        process.stdout.write("*");
      }
    };
    process.stdin.on("data", onData);
  });
}

(async () => {
  const username = await prompt("Admin username [admin]: ") || "admin";
  const password = await prompt("New admin password: ", true);
  const confirm = await prompt("Confirm password: ", true);
  if (!password || password.length < 8) throw new Error("Password must be at least 8 characters");
  if (password !== confirm) throw new Error("Passwords do not match");

  const hash = await bcrypt.hash(password, 12);
  let contents = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  contents = updateEnv(contents, "ADMIN_USERNAME", username);
  contents = updateEnv(contents, "ADMIN_PASSWORD_HASH", hash);
  contents = contents.replace(/^ADMIN_PASSWORD=.*$/m, "");
  fs.writeFileSync(envPath, contents, { encoding: "utf8", mode: 0o600 });
  console.log("Admin credentials updated in .env");
})().catch(error => {
  console.error(error.message);
  process.exit(1);
});
