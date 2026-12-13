<?php

return [
    Modules\Catalog\Providers\CatalogServiceProvider::class,
    App\Providers\AppServiceProvider::class,
    App\Providers\TelescopeServiceProvider::class,
    Modules\Auth\Providers\AuthServiceProvider::class,
    Modules\Users\Providers\UsersServiceProvider::class,
    Modules\Media\Providers\MediaServiceProvider::class,
    Modules\Website\WebsiteAdmin\Providers\WebsiteAdminServiceProvider::class,
    Modules\Website\Blog\Providers\BlogServiceProvider::class,
    Modules\Website\Pages\Providers\PagesServiceProvider::class,
    Modules\Website\Contact\Providers\ContactServiceProvider::class,
    Modules\Website\SEO\Providers\SeoServiceProvider::class,
    Modules\Log\Providers\LogServiceProvider::class,
];
