import {AspectRatio} from '@astryxdesign/core/AspectRatio';
import {HStack} from '@astryxdesign/core/HStack';

interface DealXLogoProps {
  variant?: 'nav-desktop' | 'nav-mobile' | 'footer';
}

export function DealXLogo({variant = 'nav-desktop'}: DealXLogoProps) {
  const logoWidth =
    variant === 'footer' ? 184 : variant === 'nav-mobile' ? 144 : 172;
  return (
    <HStack width={logoWidth} align="center">
      <AspectRatio ratio={589 / 161} fit="contain">
        <img
          src="/assets/dealx-logo.png"
          alt="DealX — A Cipher Suite Solutions Product"
        />
      </AspectRatio>
    </HStack>
  );
}
