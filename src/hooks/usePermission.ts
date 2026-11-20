// src/hooks/usePermission.ts
import { useAppSelector } from '../store';
import { can, Feature } from '../config/permissions';

export function usePermission() {
    const { user } = useAppSelector((s) => s.auth);
    const role = user?.role;
    return {
        role,
        isOwner: role === 'owner',
        can: (feature: Feature) => can(role, feature),
    };
}
