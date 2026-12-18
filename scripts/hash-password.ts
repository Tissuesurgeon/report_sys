import bcrypt from "bcryptjs";

const pw = process.argv[2];
if (!pw) {
  console.error("Usage: npm run hash-password -- <password>");
  process.exit(1);
}
const hash = bcrypt.hashSync(pw, 12);
console.log(hash);
console.error("\nFor .env (dollar signs escaped so Next.js does not expand them):");
console.error(`ADMIN_PASSWORD_HASH="${hash.replace(/\$/g, "\\$")}"`);
