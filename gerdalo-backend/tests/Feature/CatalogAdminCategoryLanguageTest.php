<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Users\Models\User;
use Tests\TestCase;

class CatalogAdminCategoryLanguageTest extends TestCase
{
    use RefreshDatabase;

    private function admin(array $permissions): User
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        $user=User::create(['email'=>uniqid().'@example.test','first_name'=>'Catalog','last_name'=>'Admin','password'=>bcrypt('test'),'type'=>'admin','user_type'=>'Admin','is_active'=>true]);
        $user->givePermissionTo($permissions);
        $this->actingAs($user,'api');
        return $user;
    }

    private function categoryPayload(string $faSlug='پوشاک', string $enSlug='clothing'): array
    {
        return ['is_active'=>true,'position'=>2,'translations'=>[
            'fa'=>['name'=>'پوشاک','slug'=>$faSlug,'description'=>'توضیح فارسی','print_description'=>'راهنمای چاپ فارسی'],
            'en'=>['name'=>'Clothing','slug'=>$enSlug,'description'=>'English description','print_description'=>'English print guide'],
        ]];
    }

    public function test_bilingual_category_crud_status_order_and_validation(): void
    {
        $this->admin(['catalog.categories.view','catalog.categories.create','catalog.categories.update']);
        $id=$this->postJson('/api/v1/admin/catalog/categories',$this->categoryPayload())
            ->assertCreated()->assertJsonPath('is_active',true)->assertJsonPath('position',2)
            ->assertJsonPath('translations.fa.print_description','راهنمای چاپ فارسی')->json('id');
        $this->getJson('/api/v1/admin/catalog/categories?search=Clothing')->assertOk()->assertJsonPath('categories.total',1)->assertJsonPath('categories.data.0.translations.en.name','Clothing');
        $updated=$this->categoryPayload('لباس','apparel'); $updated['version']=1; $updated['is_active']=false; $updated['position']=9; $updated['translations']['en']['name']='Apparel';
        $this->putJson('/api/v1/admin/catalog/categories/'.$id,$updated)->assertOk()->assertJsonPath('is_active',false)->assertJsonPath('position',9)->assertJsonPath('translations.en.slug','apparel');
        $this->assertDatabaseHas('seo_redirects', ['old_url' => '/en/products/category/clothing', 'new_url' => '/en/products/category/apparel', 'code' => 308]);
        $this->assertDatabaseHas('catalog_categories',['id'=>$id,'name'=>'پوشاک','slug'=>'لباس','is_active'=>false,'position'=>9]);
        $this->assertDatabaseHas('content_translations',['category_id'=>$id,'locale'=>'en','name'=>'Apparel','print_description'=>'English print guide']);

        $this->postJson('/api/v1/admin/catalog/categories',$this->categoryPayload('دوم','apparel'))->assertStatus(422)->assertJsonValidationErrors('translations.en.slug');
        $bad=$this->categoryPayload('اسکریپت','script'); $bad['translations']['fa']['description']='<script>alert(1)</script>';
        $this->postJson('/api/v1/admin/catalog/categories',$bad)->assertStatus(422)->assertJsonValidationErrors('translations.fa.description');
        $missing=$this->categoryPayload(); $missing['translations']['en']['status'] = 'published'; unset($missing['translations']['en']['name']);
        $this->actingAs($this->admin(['catalog.categories.create', 'catalog.categories.publish']), 'api');
        $this->postJson('/api/v1/admin/catalog/categories',$missing)->assertStatus(422)->assertJsonValidationErrors('translations.en.name');
    }

    public function test_languages_are_read_only_through_the_api_even_with_legacy_admin_permissions(): void
    {
        $this->admin(['catalog.languages.view', 'catalog.languages.create', 'catalog.languages.update', 'catalog.languages.delete']);
        $url = '/api/v1/admin/catalog/languages';
        $this->getJson($url)->assertNotFound();
        $this->postJson($url, ['code' => 'de', 'name' => 'Deutsch', 'direction' => 'ltr', 'is_active' => true, 'position' => 3])->assertNotFound();
        $this->putJson($url.'/en', ['is_active' => false])->assertNotFound();
        $this->postJson($url.'/en/default')->assertNotFound();
        $this->deleteJson($url.'/en')->assertNotFound();
        $this->getJson('/api/v1/languages')->assertOk()->assertJsonCount(2)
            ->assertJsonPath('0.code', 'fa')->assertJsonPath('0.is_default', true)->assertJsonPath('0.direction', 'rtl')
            ->assertJsonPath('1.code', 'en')->assertJsonPath('1.direction', 'ltr');
    }

    public function test_every_admin_operation_is_denied_without_its_permission(): void
    {
        $this->getJson('/api/v1/admin/catalog/categories')->assertUnauthorized();
        $user=$this->admin([]);
        foreach ([
            ['get','/api/v1/admin/catalog/categories',[]],['post','/api/v1/admin/catalog/categories',$this->categoryPayload()],
            ['put','/api/v1/admin/catalog/categories/1',$this->categoryPayload()],
        ] as [$method,$url,$payload]) {
            $this->json(strtoupper($method),$url,$payload)->assertForbidden();
        }
    }
}
