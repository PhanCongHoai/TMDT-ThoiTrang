const { query, sql, poolPromise } = require('../../config/db');
const { membershipJoin } = require('./membership');
const OrderRepository = require('../orders/orders.repository');

const USER_SELECT_COLUMNS = `
  u.id, u.full_name, u.email, u.phone, u.address,
  membership.vip_tier, u.vip_tier_floor, u.vip_points, spent.total_spent,
  COALESCE(u.is_active, 1) AS is_active, u.locked_reason, u.locked_at,
  r.role_name, u.created_at
`;

class UserRepository {
  static async findIdByEmail(email) {
    const res = await query('SELECT id FROM users WHERE email = @email', { email });
    return res.recordset[0]?.id || null;
  }

  static async findProfileById(userId) {
    const userResult = await query(`
      SELECT ${USER_SELECT_COLUMNS}
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      ${membershipJoin}
      WHERE u.id = @userId
    `, { userId });

    if (!userResult.recordset.length) return null;
    const user = userResult.recordset[0];
    user.orders = await OrderRepository.findOrderSummaries(user.id, { offset: 0, limit: 10 });

    const historyRes = await query(`
      IF OBJECT_ID('dbo.membership_history', 'U') IS NOT NULL
        SELECT TOP 10 id, from_tier, to_tier, reason, updated_by_name, changed_at
        FROM dbo.membership_history
        WHERE user_id = @userId
        ORDER BY changed_at DESC, id DESC;

      IF OBJECT_ID('dbo.account_status_history', 'U') IS NOT NULL
        SELECT TOP 10 id, action, reason, email_sent, acted_by_name, acted_at
        FROM dbo.account_status_history
        WHERE user_id = @userId
        ORDER BY acted_at DESC, id DESC;
    `, { userId });

    user.membershipHistory = historyRes.recordsets?.[0] || [];
    user.statusHistory = historyRes.recordsets?.[1] || [];
    return user;
  }

  static async updateOwnProfile(userId, { fullName, phone, address }) {
    await query(`
      UPDATE users
      SET full_name = @fullName, phone = @phone, address = @address
      WHERE id = @userId
    `, {
      userId,
      fullName,
      phone: phone || '',
      address: address || ''
    });
  }

  static async findShippingInfo(userId) {
    const result = await query('SELECT full_name, phone, address FROM users WHERE id = @userId', { userId });
    return result.recordset[0] || null;
  }

  static async findAll({ search, tier, role, status, page, limit } = {}) {
    const conditions = [];
    const params = {};

    if (search) {
      conditions.push('(u.full_name LIKE @search OR u.email LIKE @search OR u.phone LIKE @search)');
      params.search = `%${search}%`;
    }
    if (tier) {
      conditions.push('UPPER(membership.vip_tier) = @tier');
      params.tier = tier.toUpperCase();
    }
    if (role) {
      conditions.push("UPPER(COALESCE(r.role_name, 'CUSTOMER')) = @role");
      params.role = role.toUpperCase();
    }
    if (status === 'ACTIVE') {
      conditions.push('COALESCE(u.is_active, 1) = 1');
    } else if (status === 'LOCKED') {
      conditions.push('COALESCE(u.is_active, 1) = 0');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const baseFrom = `
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      ${membershipJoin}
      ${whereClause}
    `;

    const usePagination = Number.isInteger(page) && page > 0 && Number.isInteger(limit) && limit > 0;
    if (!usePagination) {
      const result = await query(`
        SELECT ${USER_SELECT_COLUMNS}
        ${baseFrom}
        ORDER BY u.id ASC
      `, params);
      return {
        items: result.recordset,
        total: result.recordset.length,
        pagination: null
      };
    }

    params.offset = (page - 1) * limit;
    params.limit = limit;
    const result = await query(`
      SELECT COUNT(*) AS total ${baseFrom};
      SELECT ${USER_SELECT_COLUMNS}
      ${baseFrom}
      ORDER BY u.id ASC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `, params);

    const total = Number(result.recordsets[0]?.[0]?.total || 0);
    return {
      items: result.recordsets[1] || [],
      total,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    };
  }

  static async findBasicForAdminUpdate(userId) {
    const res = await query(`
      SELECT u.id, u.full_name, u.email, u.role_id, membership.vip_tier AS current_tier,
             u.vip_tier_floor, COALESCE(u.is_active, 1) AS is_active, u.locked_reason
      FROM users u
      ${membershipJoin}
      WHERE u.id = @id
    `, { id: userId });
    return res.recordset[0] || null;
  }

  static async updateMembershipAndRole(userId, { vipTier, roleName, reason, previousTier, actorId, actorName }) {
    await query(`
      UPDATE users
      SET vip_tier_floor = COALESCE(@vipTier, vip_tier_floor),
          role_id = COALESCE((SELECT id FROM roles WHERE role_name = @roleName), role_id)
      WHERE id = @id
    `, { id: userId, vipTier: vipTier ?? null, roleName: roleName ?? null });

    const updatedRes = await query(`
      SELECT ${USER_SELECT_COLUMNS}
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      ${membershipJoin}
      WHERE u.id = @id
    `, { id: userId });
    const updatedUser = updatedRes.recordset[0];

    if (vipTier !== undefined && updatedUser && updatedUser.vip_tier !== previousTier) {
      await query(`
        IF OBJECT_ID('dbo.membership_history', 'U') IS NOT NULL
          INSERT INTO dbo.membership_history (user_id, from_tier, to_tier, reason, updated_by, updated_by_name)
          VALUES (@userId, @fromTier, @toTier, @reason, @updatedBy, @updatedByName)
      `, {
        userId,
        fromTier: previousTier,
        toTier: updatedUser.vip_tier,
        reason: reason || 'Quản trị viên điều chỉnh sàn hạng thành viên',
        updatedBy: actorId,
        updatedByName: actorName
      });
    }

    return updatedUser;
  }

  static async setAccountStatus(userId, { isActive, reason, emailSent, actorId, actorName }) {
    const transaction = new sql.Transaction(await poolPromise);
    await transaction.begin();
    try {
      await new sql.Request(transaction)
        .input('id', sql.Int, userId)
        .input('isActive', sql.Bit, isActive ? 1 : 0)
        .input('lockedReason', sql.NVarChar(500), isActive ? null : reason)
        .query(`
          UPDATE users
          SET is_active = @isActive,
              locked_reason = @lockedReason,
              locked_at = CASE WHEN @isActive = 1 THEN NULL ELSE SYSDATETIME() END
          WHERE id = @id
        `);

      await new sql.Request(transaction)
        .input('userId', sql.Int, userId)
        .input('action', sql.NVarChar(20), isActive ? 'UNLOCKED' : 'LOCKED')
        .input('reason', sql.NVarChar(500), reason || null)
        .input('emailSent', sql.Bit, emailSent ? 1 : 0)
        .input('actedBy', sql.Int, actorId || null)
        .input('actedByName', sql.NVarChar(120), actorName || null)
        .query(`
          IF OBJECT_ID('dbo.account_status_history', 'U') IS NOT NULL
            INSERT INTO dbo.account_status_history (user_id, action, reason, email_sent, acted_by, acted_by_name)
            VALUES (@userId, @action, @reason, @emailSent, @actedBy, @actedByName)
        `);

      await transaction.commit();

      const updatedRes = await query(`
        SELECT ${USER_SELECT_COLUMNS}
        FROM users u
        LEFT JOIN roles r ON u.role_id = r.id
        ${membershipJoin}
        WHERE u.id = @id
      `, { id: userId });
      return updatedRes.recordset[0] || null;
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  }
}

module.exports = UserRepository;
