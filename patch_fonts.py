# patch_fonts.py
# Chạy: python patch_fonts.py
# Tự động thêm FONTS import + thay fontWeight → fontFamily

import os, re

PROJECT = r"C:\Users\Admin\nha-tro-app\src"

FILES = [
    r"components\common\Badge.tsx",
    r"components\common\Button.tsx",
    r"components\common\Card.tsx",
    r"components\common\CCCDPicker.tsx",
    r"components\common\Input.tsx",
    r"components\invoice\InvoiceCard.tsx",
    r"components\room\RoomCard.tsx",
    r"components\room\RoomImagePicker.tsx",
    r"screens\admin\DashboardScreen.tsx",
    r"screens\admin\ProfileScreen.tsx",
    r"screens\admin\contracts\ContractFormScreen.tsx",
    r"screens\admin\contracts\ContractListScreen.tsx",
    r"screens\admin\feedback\FeedbackManageScreen.tsx",
    r"screens\admin\incidents\IncidentManageScreen.tsx",
    r"screens\admin\incidents\MaintenanceScreen.tsx",
    r"screens\admin\invoices\InvoiceDetailScreen.tsx",
    r"screens\admin\invoices\InvoiceGenerateScreen.tsx",
    r"screens\admin\invoices\InvoiceListScreen.tsx",
    r"screens\admin\rooms\RoomAmenityScreen.tsx",
    r"screens\admin\rooms\RoomDetailScreen.tsx",
    r"screens\admin\rooms\RoomFormScreen.tsx",
    r"screens\admin\rooms\RoomListScreen.tsx",
    r"screens\admin\services\ServiceManageScreen.tsx",
    r"screens\admin\services\ServiceRequestManageScreen.tsx",
    r"screens\admin\stats\StatisticsScreen.tsx",
    r"screens\admin\tenants\TenantDetailScreen.tsx",
    r"screens\admin\tenants\TenantEditScreen.tsx",
    r"screens\admin\tenants\TenantListScreen.tsx",
    r"screens\auth\LoginScreen.tsx",
    r"screens\auth\RegisterScreen.tsx",
    r"screens\chat\ChatListScreen.tsx",
    r"screens\chat\ChatRoomScreen.tsx",
    r"screens\tenant\AIChatScreen.tsx",
    r"screens\tenant\ChangePasswordScreen.tsx",
    r"screens\tenant\ContractViewScreen.tsx",
    r"screens\tenant\FeedbackScreen.tsx",
    r"screens\tenant\IncidentReportScreen.tsx",
    r"screens\tenant\InvoiceListTenantScreen.tsx",
    r"screens\tenant\PaymentScreen.tsx",
    r"screens\tenant\RoomViewScreen.tsx",
    r"screens\tenant\TenantHomeScreen.tsx",
    r"screens\tenant\TenantProfileScreen.tsx",
    r"screens\tenant\TenantServiceScreen.tsx",
]

# Map fontWeight → fontFamily
WEIGHT_MAP = {
    "'900'": "FONTS.bold",
    '"900"': "FONTS.bold",
    "'800'": "FONTS.bold",
    '"800"': "FONTS.bold",
    "'700'": "FONTS.bold",
    '"700"': "FONTS.bold",
    "'600'": "FONTS.semiBold",
    '"600"': "FONTS.semiBold",
    "'500'": "FONTS.medium",
    '"500"': "FONTS.medium",
    "'400'": "FONTS.regular",
    '"400"': "FONTS.regular",
    "'300'": "FONTS.regular",
    '"300"': "FONTS.regular",
    "bold":  "FONTS.bold",
    "normal":"FONTS.regular",
}

def calc_import_prefix(filepath):
    """Tính prefix ../ dựa vào độ sâu file"""
    rel = os.path.relpath(filepath, PROJECT)
    depth = len(rel.split(os.sep)) - 1
    return "../" * depth

def patch_file(filepath):
    if not os.path.exists(filepath):
        print(f"  SKIP (not found): {filepath}")
        return

    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    original = content
    changed  = False

    # 1. Thay fontWeight: 'xxx' → fontFamily: FONTS.xxx
    def replace_weight(m):
        val = m.group(1).strip().strip("'\"")
        key_single = f"'{val}'"
        key_double = f'"{val}"'
        font = WEIGHT_MAP.get(key_single) or WEIGHT_MAP.get(key_double) or WEIGHT_MAP.get(val)
        if font:
            return f'fontFamily: {font}'
        return m.group(0)

    new_content = re.sub(
        r"fontWeight:\s*(['\"](?:900|800|700|600|500|400|300)['\"]|bold|normal)",
        replace_weight,
        content
    )

    if new_content != content:
        content = new_content
        changed = True

    # 2. Thêm fontFamily: FONTS.regular cho Text nếu chưa có (bỏ qua — quá rộng)

    # 3. Thêm import FONTS nếu file có FONTS. và chưa import
    if 'FONTS.' in content and 'FONTS } from' not in content and "FONTS} from" not in content:
        prefix    = calc_import_prefix(filepath)
        constants = f"{prefix}config/constants"
        # Kiểm tra đã import APP_COLORS chưa
        if f"APP_COLORS }} from '{constants}'" in content or f'APP_COLORS }} from "{constants}"' in content:
            content = content.replace(
                f"APP_COLORS }} from '{constants}'",
                f"APP_COLORS, FONTS }} from '{constants}'"
            ).replace(
                f'APP_COLORS }} from "{constants}"',
                f'APP_COLORS, FONTS }} from "{constants}"'
            )
        elif f"{{ APP_COLORS }} from '{constants}'" in content:
            content = content.replace(
                f"{{ APP_COLORS }} from '{constants}'",
                f"{{ APP_COLORS, FONTS }} from '{constants}'"
            )
        else:
            # Thêm import mới sau dòng import đầu tiên
            lines = content.split('\n')
            insert_idx = 0
            for i, line in enumerate(lines):
                if line.startswith('import '):
                    insert_idx = i + 1
            lines.insert(insert_idx, f"import {{ FONTS }} from '{constants}';")
            content = '\n'.join(lines)
        changed = True

    if changed:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)
        print(f"  OK: {os.path.basename(filepath)}")
    else:
        print(f"  --: {os.path.basename(filepath)} (no change)")

print("=" * 50)
print("Patching fonts: fontWeight → fontFamily FONTS")
print("=" * 50)

for rel_path in FILES:
    full_path = os.path.join(PROJECT, rel_path)
    patch_file(full_path)

print("=" * 50)
print("DONE! Restart: npx expo start --clear")
