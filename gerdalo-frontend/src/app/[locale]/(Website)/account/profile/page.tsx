import Stack from "@mui/material/Stack";

import PersonalInformationForm from "@/components/website/account/PersonalInformationForm";

export const metadata = { robots: { index: false, follow: false } };

export default function AccountPage() {
  return (
    <Stack spacing={3}>
      <PersonalInformationForm />

    </Stack>
  );
}
