<?php

namespace Modules\Users\Support;

final class IranAddressLocations
{
    public function all(): array
    {
        return json_decode(
            file_get_contents(__DIR__.'/../Resources/iran-address-locations/locations.json'),
            true,
            flags: JSON_THROW_ON_ERROR,
        );
    }
}
