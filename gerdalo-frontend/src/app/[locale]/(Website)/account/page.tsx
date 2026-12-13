import Stack from "@mui/material/Stack";
import MarketplaceProfile from "@/components/website/account/MarketplaceProfile";
import PersonalInformationForm from "@/components/website/account/PersonalInformationForm";

export const metadata = { robots: { index: false, follow: false } };

export default function AccountPage() {
  return (
    <Stack spacing={3}>
      <PersonalInformationForm />
      <MarketplaceProfile />
    </Stack>
  );
}
