import { requireNativeView, requireOptionalNativeModule } from 'expo';

// null where the module is not built in (iOS, or a development build made before it was added).
export default requireOptionalNativeModule('NavigationBar') ? requireNativeView('NavigationBar') : null;
