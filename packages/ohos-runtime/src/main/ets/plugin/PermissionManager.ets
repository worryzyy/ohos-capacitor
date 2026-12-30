import { abilityAccessCtrl, bundleManager, common, PermissionRequestResult, Permissions } from '@kit.AbilityKit';
import { Logger } from '../core/Logger';

export type CapacitorPermissionState = 'granted' | 'denied' | 'prompt';

export class PermissionManager {
  private readonly context: common.Context;
  private cachedTokenId: number | null = null;
  private readonly deniedPermissions: Set<string> = new Set<string>();

  constructor(context: common.Context) {
    this.context = context;
  }

  private getAccessTokenId(): number {
    if (this.cachedTokenId !== null) {
      return this.cachedTokenId;
    }
    const flags: number = bundleManager.BundleFlag.GET_BUNDLE_INFO_WITH_APPLICATION;
    const info: bundleManager.BundleInfo = bundleManager.getBundleInfoForSelfSync(flags);
    this.cachedTokenId = info.appInfo.accessTokenId;
    return this.cachedTokenId;
  }

  checkPermission(permission: Permissions): CapacitorPermissionState {
    try {
      const atManager: abilityAccessCtrl.AtManager = abilityAccessCtrl.createAtManager();
      const tokenId: number = this.getAccessTokenId();
      const status: abilityAccessCtrl.GrantStatus = atManager.checkAccessTokenSync(tokenId, permission);
      if (status === abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED) {
        this.deniedPermissions.delete(permission);
        return 'granted';
      }
      return this.deniedPermissions.has(permission) ? 'denied' : 'prompt';
    } catch (err) {
      Logger.warn('PermissionManager', `checkPermission(${permission}) failed: ${String(err)}`);
      return 'denied';
    }
  }

  checkAliases(aliases: Map<string, Array<Permissions>>): Record<string, Object> {
    const result: Record<string, Object> = {};
    aliases.forEach((perms: Array<Permissions>, alias: string) => {
      let state: CapacitorPermissionState = 'granted';
      for (let i = 0; i < perms.length; i++) {
        const s: CapacitorPermissionState = this.checkPermission(perms[i]);
        if (s === 'denied') {
          state = 'denied';
          break;
        }
        if (s === 'prompt') {
          state = 'prompt';
        }
      }
      result[alias] = state;
    });
    return result;
  }

  async requestAliases(
    aliases: Map<string, Array<Permissions>>,
    requestedAliasNames?: Array<string>
  ): Promise<Record<string, Object>> {
    const targetAliases: Map<string, Array<Permissions>> = new Map<string, Array<Permissions>>();
    const allPerms: Array<Permissions> = [];
    const permSet: Set<string> = new Set<string>();

    aliases.forEach((perms: Array<Permissions>, alias: string) => {
      if (requestedAliasNames !== undefined && requestedAliasNames.length > 0 && !requestedAliasNames.includes(alias)) {
        return;
      }
      targetAliases.set(alias, perms);
      for (let i = 0; i < perms.length; i++) {
        if (!permSet.has(perms[i])) {
          permSet.add(perms[i]);
          allPerms.push(perms[i]);
        }
      }
    });

    if (allPerms.length === 0) {
      return this.checkAliases(targetAliases);
    }

    const grantedMap: Map<string, CapacitorPermissionState> = new Map<string, CapacitorPermissionState>();
    try {
      const atManager: abilityAccessCtrl.AtManager = abilityAccessCtrl.createAtManager();
      const res: PermissionRequestResult =
        await atManager.requestPermissionsFromUser(this.context, allPerms);
      for (let i = 0; i < res.permissions.length; i++) {
        const pName: string = res.permissions[i];
        const authRes: number = res.authResults[i];
        if (authRes === 0) {
          this.deniedPermissions.delete(pName);
          grantedMap.set(pName, 'granted');
        } else {
          this.deniedPermissions.add(pName);
          grantedMap.set(pName, 'denied');
        }
      }
    } catch (err) {
      Logger.error('PermissionManager', `requestPermissionsFromUser failed: ${String(err)}`);
      for (let i = 0; i < allPerms.length; i++) {
        this.deniedPermissions.add(allPerms[i]);
        grantedMap.set(allPerms[i], 'denied');
      }
    }

    const out: Record<string, Object> = {};
    targetAliases.forEach((perms: Array<Permissions>, alias: string) => {
      let state: CapacitorPermissionState = 'granted';
      for (let i = 0; i < perms.length; i++) {
        const st: CapacitorPermissionState = grantedMap.get(perms[i]) ?? this.checkPermission(perms[i]);
        if (st === 'denied') {
          state = 'denied';
          break;
        }
        if (st === 'prompt') {
          state = 'prompt';
        }
      }
      out[alias] = state;
    });
    return out;
  }
}
