import { MENU_ITEMS } from '../config/menuRegistry.js';
import {
  ADVANCED_PERMISSION_DEFINITIONS,
  ADVANCED_ROLE_DEFINITIONS,
  PERMISSIONS,
} from '../config/permissions.js';
import { Permission, Role } from '../models/index.js';

/**
 * Ensures newly added permissions, system roles, and Super Admin menuKeys/permissions
 * are synced into MongoDB on server startup without overwriting custom role edits.
 */
export const syncPermissionsAndSuperAdmin = async (): Promise<void> => {
  await Permission.bulkWrite(
    ADVANCED_PERMISSION_DEFINITIONS.map((perm) => ({
      updateOne: {
        filter: { key: perm.key },
        update: { $set: { ...perm, isActive: true } },
        upsert: true,
      },
    }))
  );

  const allPermissions = await Permission.find({ isActive: true }).select('_id key').lean();
  const permIdByKey = new Map(allPermissions.map((p) => [p.key, p._id]));

  const superAdminPermIds = allPermissions
    .filter((p) => p.key !== PERMISSIONS.EOD_RECEIVE_ALL)
    .map((p) => p._id);
  const allActiveMenuKeys = MENU_ITEMS.filter((m) => m.active).map((m) => m.id);

  await Role.updateOne(
    { slug: 'super_admin' },
    {
      $addToSet: {
        permissions: { $each: superAdminPermIds },
        menuKeys: { $each: allActiveMenuKeys },
      },
    }
  );

  for (const roleDef of ADVANCED_ROLE_DEFINITIONS) {
    const exists = await Role.exists({ slug: roleDef.slug });
    if (exists) continue;
    const permIds = roleDef.permissionKeys
      .map((k) => permIdByKey.get(k))
      .filter((id): id is NonNullable<typeof id> => Boolean(id));

    await Role.create({
      name: roleDef.name,
      slug: roleDef.slug,
      description: roleDef.description,
      isSystem: roleDef.isSystem,
      permissions: permIds,
      menuKeys: roleDef.menuKeys,
      isActive: true,
    });
  }
};
