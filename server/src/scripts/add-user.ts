import { hashPassword } from '../auth/password.js'
import { emptySettings } from '../common/types.js'
import { newId } from '../common/util.js'
import { JsonDataStore } from '../store/json-data-store.js'

// Creates a user (and the company if it does not exist yet).
//
//   npm run user:add -- --company "Brightview Windows" --name "Anna Collins" \
//       --email anna@example.com --username anna [--role admin]
//
// The password is read from ADD_USER_PASSWORD, or --password, so it does not have to be typed in the command.

try {
  process.loadEnvFile()
} catch {
  // no .env file
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

const company = arg('company')
const name = arg('name')
const email = arg('email')
const username = arg('username')
const password = arg('password') ?? process.env.ADD_USER_PASSWORD
const role = arg('role') ?? 'member'

if (!company || !name || !email || !username || !password) {
  console.error(
    'Usage: npm run user:add -- --company "Name" --name "Full Name" --email a@b.c --username user\n' +
      'and set the password with ADD_USER_PASSWORD=... (or --password ...).',
  )
  process.exit(1)
}
if (role !== 'admin' && role !== 'member') {
  console.error('--role must be "admin" or "member".')
  process.exit(1)
}
if (password.length < 8) {
  console.error('The password must have at least 8 characters.')
  process.exit(1)
}

const store = await JsonDataStore.open(process.env.DATA_DIR ?? './data')

const companies = store.table('companies')
let comp = (await companies.list()).find((c) => c.name.toLowerCase() === company.toLowerCase())
if (!comp) {
  comp = await companies.insert({ id: newId('c'), name: company })
  await store
    .table('settings')
    .insert({ id: comp.id, companyId: comp.id, ...emptySettings(company) })
  console.log(`Created company "${company}" (${comp.id}).`)
}

const users = store.table('users')
const taken = (await users.list()).some(
  (u) => u.email.toLowerCase() === email.toLowerCase() || u.username.toLowerCase() === username.toLowerCase(),
)
if (taken) {
  console.error('A user with this email or username already exists.')
  await store.flush()
  process.exit(1)
}

await users.insert({
  id: newId('u'),
  companyId: comp.id,
  name,
  email,
  username,
  passwordHash: await hashPassword(password),
  ...(role === 'admin' ? { role: 'admin' as const } : {}),
})
await store.flush()
console.log(`Created ${role === 'admin' ? 'ADMIN ' : ''}user "${username}" for "${comp.name}". They can log in now.`)
