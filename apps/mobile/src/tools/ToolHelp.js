import { useI18n } from '../i18n';
import { Hint } from '../ui/Field';
import { Collapsible } from '../ui/Section';

export const ToolHelp = ({ children }) => {
	const { t } = useI18n();

	return (
		<Collapsible title={t('mobile:tools.howItWorks')}>
			<Hint>{children}</Hint>
		</Collapsible>
	);
};
