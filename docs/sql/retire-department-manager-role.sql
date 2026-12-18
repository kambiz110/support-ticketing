-- Retire the DepartmentManager role on an existing database.
-- The role never granted capabilities beyond Requester, so its members are moved to Requester
-- before the role row is removed. The script is idempotent and safe to run more than once.
--
-- Why a manual script: automatic seeding/migration is disabled in Program.cs, so the
-- DatabaseSeeder retirement step does not run on startup. Run this once against the target
-- database (e.g. sqlcmd -S . -d DbSupportTicketing -i docs\sql\retire-department-manager-role.sql).

SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @retiredRoleId uniqueidentifier =
    (SELECT TOP (1) [Id] FROM [AspNetRoles] WHERE [Name] = N'DepartmentManager');
DECLARE @requesterRoleId uniqueidentifier =
    (SELECT TOP (1) [Id] FROM [AspNetRoles] WHERE [Name] = N'Requester');

IF @retiredRoleId IS NOT NULL
BEGIN
    IF @requesterRoleId IS NULL
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50000, N'Role Requester was not found; DepartmentManager was left unchanged.', 1;
    END

    -- Move current DepartmentManager members to Requester without creating duplicate rows.
    INSERT INTO [AspNetUserRoles] ([UserId], [RoleId])
    SELECT ur.[UserId], @requesterRoleId
    FROM [AspNetUserRoles] ur
    WHERE ur.[RoleId] = @retiredRoleId
      AND NOT EXISTS (
          SELECT 1
          FROM [AspNetUserRoles] existing
          WHERE existing.[UserId] = ur.[UserId]
            AND existing.[RoleId] = @requesterRoleId
      );

    DELETE FROM [AspNetUserRoles] WHERE [RoleId] = @retiredRoleId;
    DELETE FROM [AspNetRoles] WHERE [Id] = @retiredRoleId;
END

COMMIT TRANSACTION;
