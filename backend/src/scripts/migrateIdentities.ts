import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Employee, IdentityRegistry, User } from '../models/index.js';
import { normalizeAndValidatePhone } from '../utils/phone.js';

const migrateIdentities = async () => {
  await connectDatabase();
  await IdentityRegistry.syncIndexes();

  const conflicts: string[] = [];
  let registeredEmails = 0;
  let registeredPhones = 0;

  const users = await User.find({}).lean();
  for (const u of users) {
    const email = u.email.trim().toLowerCase();
    const existing = await IdentityRegistry.findOne({ type: 'email', value: email });
    if (!existing) {
      await IdentityRegistry.create({
        type: 'email',
        value: email,
        userId: u._id,
        employeeId: u.employeeId,
      });
      registeredEmails += 1;
    }
  }

  const employees = await Employee.find({}).lean();
  for (const emp of employees) {
    const email = emp.email.trim().toLowerCase();
    const existingEmail = await IdentityRegistry.findOne({ type: 'email', value: email });
    if (!existingEmail) {
      await IdentityRegistry.create({
        type: 'email',
        value: email,
        employeeId: emp._id,
        userId: emp.userId,
      });
      registeredEmails += 1;
    } else if (!existingEmail.employeeId && String(existingEmail.userId) !== '') {
      existingEmail.employeeId = emp._id as never;
      await existingEmail.save();
    }

    const rawMobile = emp.mobileNumber || emp.phone;
    if (rawMobile) {
      try {
        const norm = normalizeAndValidatePhone(emp.countryCode || '+91', rawMobile);
        const existingPhone = await IdentityRegistry.findOne({
          type: 'phone',
          value: norm.phoneE164,
        });
        if (!existingPhone) {
          await IdentityRegistry.create({
            type: 'phone',
            value: norm.phoneE164,
            employeeId: emp._id,
            userId: emp.userId,
          });
          await Employee.updateOne(
            { _id: emp._id },
            {
              $set: {
                countryCode: norm.countryCode,
                mobileNumber: norm.mobileNumber,
                phoneE164: norm.phoneE164,
              },
            }
          );
          registeredPhones += 1;
        } else if (String(existingPhone.employeeId) !== String(emp._id)) {
          conflicts.push(
            `Duplicate phone ${norm.phoneE164}: Employee ${emp.email} conflicts with ${existingPhone.employeeId}`
          );
        }
      } catch (err) {
        conflicts.push(
          `Invalid legacy phone for ${emp.email}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  }

  console.log(
    `[Migrate:Identities] Registered ${registeredEmails} emails, ${registeredPhones} phones.`
  );
  if (conflicts.length > 0) {
    console.warn('[Migrate:Identities] Conflicts requiring manual review:');
    for (const c of conflicts) console.warn('  -', c);
  }

  await disconnectDatabase();
};

migrateIdentities().catch(async (err) => {
  console.error('[Migrate:Identities] Failed:', err);
  await disconnectDatabase();
  process.exit(1);
});
