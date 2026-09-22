<?php

namespace Modules\Media\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Modules\Media\Models\Media;

class UploadMediaRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return auth()->check();
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            'file' => [
                'required',
                'file',
                'max:' . (Media::MAX_VIDEO_SIZE / 1024), // Convert to KB (100MB max for videos)
                'mimes:jpeg,jpg,png,gif,webp,pdf,doc,docx,xls,xlsx,txt,csv,mp4,mpeg,mov,avi,webm,mp3,wav,ogg',
                function ($attribute, $value, $fail) {
                    // Additional security validation for filename
                    if ($value) {
                        $filename = $value->getClientOriginalName();
                        
                        // Check for path traversal
                        if (preg_match('/\.\./', $filename) || preg_match('/[\/\\\\]/', $filename)) {
                            $fail('The filename contains invalid characters.');
                        }
                        
                        // Check for dangerous extensions
                        $dangerousExtensions = ['php', 'phtml', 'php3', 'php4', 'php5', 'php7', 'phps', 'pht', 'phar', 'exe', 'sh', 'bat', 'cmd'];
                        $extension = strtolower($value->getClientOriginalExtension());
                        if (in_array($extension, $dangerousExtensions)) {
                            $fail('This file type is not allowed for security reasons.');
                        }
                    }
                },
            ],
            'is_private' => 'nullable|boolean',
            'alt_text' => 'nullable|string|max:500',
            'description' => 'nullable|string|max:1000',
        ];
    }

    /**
     * Get custom messages for validator errors.
     */
    public function messages(): array
    {
        return [
            'file.required' => 'Please select a file to upload.',
            'file.file' => 'The uploaded file is invalid.',
            'file.max' => 'The file size must not exceed the maximum allowed size (10MB for images, 50MB for documents, 100MB for videos).',
            'file.mimes' => 'The file type is not supported. Allowed types: images (jpeg, png, gif, webp), documents (pdf, doc, docx, xls, xlsx, txt, csv), videos (mp4, mpeg, mov, avi, webm), audio (mp3, wav, ogg).',
            'is_private.boolean' => 'The privacy setting must be true or false.',
            'alt_text.max' => 'The alt text must not exceed 500 characters.',
            'description.max' => 'The description must not exceed 1000 characters.',
        ];
    }
}
