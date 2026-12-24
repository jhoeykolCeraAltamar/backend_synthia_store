package com.catalogo.controller

import com.catalogo.dto.CategoryRequest
import com.catalogo.dto.CategoryResponse
import com.catalogo.dto.ProductRequest
import com.catalogo.dto.ProductResponse
import com.catalogo.dto.SyncResponse
import com.catalogo.service.CatalogService
import jakarta.validation.Valid
import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.CrossOrigin
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody

import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.OffsetDateTime


@RestController
@RequestMapping("/api")
@CrossOrigin(origins = ["*"])
class CatalogController(
    private val service: CatalogService
) {
    @GetMapping("/categories")
    fun listCategories(
        
        @RequestParam(defaultValue = "false") includeDeleted: Boolean
    ): List<CategoryResponse> = service.listCategories(includeDeleted)

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    fun createCategory(
        
        @Valid @RequestBody request: CategoryRequest
    ): CategoryResponse = service.createCategory(request)

    @PutMapping("/categories/{id}")
    fun updateCategory(
        
        @PathVariable id: String,
        @Valid @RequestBody request: CategoryRequest
    ): CategoryResponse = service.updateCategory(id, request)

    @DeleteMapping("/categories/{id}")
    fun deleteCategory(
        
        @PathVariable id: String
    ): CategoryResponse = service.deleteCategory(id)

    @GetMapping("/products")
    fun listProducts(
        
        @RequestParam(required = false) search: String?,
        @RequestParam(required = false) barcode: String?,
        @RequestParam(required = false) categoryId: String?,
        @RequestParam(defaultValue = "false") includeDeleted: Boolean
    ): List<ProductResponse> = service.listProducts(search, barcode, categoryId, includeDeleted)

    @GetMapping("/products/{id}")
    fun getProduct(
        
        @PathVariable id: String
    ): ProductResponse = service.getProduct(id)

    @PostMapping("/products")
    @ResponseStatus(HttpStatus.CREATED)
    fun createProduct(
        
        @Valid @RequestBody request: ProductRequest
    ): ProductResponse = service.createProduct(request)

    @PutMapping("/products/{id}")
    fun updateProduct(
        
        @PathVariable id: String,
        @Valid @RequestBody request: ProductRequest
    ): ProductResponse = service.updateProduct(id, request)

    @DeleteMapping("/products/{id}")
    fun deleteProduct(
        
        @PathVariable id: String
    ): ProductResponse = service.deleteProduct(id)

    @GetMapping("/sync")
    fun sync(
        
        @RequestParam(required = false)
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
        since: OffsetDateTime?
    ): SyncResponse = service.sync(since)
}
