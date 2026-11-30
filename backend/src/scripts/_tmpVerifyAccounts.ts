import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Employee, Role, User } from '../models/index.js';

const main = async () => {
  await connectDatabase();
  const sa = await Role.findOne({ slug: 'super_admin' }).lean();
  const users = await User.find({}).select('+passwordHash').lean();
  for (const u of users) {
    const isDefault = await bcrypt.compare('Test@123', u.passwordHash);
    const isSA = (u.roles ?? []).some((r) => String(r) === String(sa?._id));
    const emp = u.employeeId ? await Employee.findById(u.employeeId, { userId: 1 }).lean() : null;
    console.log(
      `${u.email.padEnd(42)} superAdmin=${isSA} defaultPwd=${isDefault} mustChange=${u.mustChangePassword} employeeLinked=${Boolean(emp && String(emp.userId) === String(u._id))}`
    );
  }
  await disconnectDatabase();
  process.exit(0);
};
void main();
