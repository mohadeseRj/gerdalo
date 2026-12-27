<?php

return [
    'local_panel_password' => env('LOCAL_PANEL_PASSWORD'),
    'sms_demo_code' => env('APP_ENV') === 'local' ? env('SMS_DEMO_CODE') : null,
    'marketplace_sms' => env('MARKETPLACE_SMS_DRIVER', 'kavenegar'),
    'notice_preview' => env('NOTICE_PREVIEW', false),

    'kavenegar' => [
        'key' => env('KAVENEGAR_API_KEY'),
        'login_template' => env('KAVENEGAR_LOGIN_TEMPLATE'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
