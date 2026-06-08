import { LightningElement, wire } from 'lwc';
import { getPicklistValues } from 'lightning/uiObjectInfoApi';

// Product schema
import CATEGORY_FIELD from '@salesforce/schema/Product__c.Category__c';
import LEVEL_FIELD from '@salesforce/schema/Product__c.Level__c';
import MATERIAL_FIELD from '@salesforce/schema/Product__c.Material__c';

// Lightning Message Service and a message channel
import { publish, MessageContext } from 'lightning/messageService';
import PRODUCTS_FILTERED_MESSAGE from '@salesforce/messageChannel/ProductsFiltered__c';

// The delay used when debouncing event handlers before firing the event
const DELAY = 350;

// Year__c is a Number field (not a Picklist), so its filter options can't come
// from getPicklistValues like Category/Level/Material. Instead we generate a
// bounded list matching the Year_In_Valid_Range validation rule on Product__c
// (see specs/001-add-year-field/research.md, Decision 2 & 3).
const YEAR_RANGE_START = 2015;
const YEAR_RANGE_END = 2035;

/**
 * Displays a filter panel to search for Product__c[].
 */
export default class ProductFilter extends LightningElement {
    searchKey = '';
    maxPrice = 10000;

    filters = {
        searchKey: '',
        maxPrice: 10000
    };

    /**
     * Selectable model years, newest first, bounded to match the
     * Year_In_Valid_Range validation rule (2015-2035).
     */
    get years() {
        const values = [];
        for (let year = YEAR_RANGE_END; year >= YEAR_RANGE_START; year--) {
            values.push({ label: String(year), value: year });
        }
        return { data: { values } };
    }

    @wire(MessageContext)
    messageContext;

    @wire(getPicklistValues, {
        recordTypeId: '012000000000000AAA',
        fieldApiName: CATEGORY_FIELD
    })
    categories;

    @wire(getPicklistValues, {
        recordTypeId: '012000000000000AAA',
        fieldApiName: LEVEL_FIELD
    })
    levels;

    @wire(getPicklistValues, {
        recordTypeId: '012000000000000AAA',
        fieldApiName: MATERIAL_FIELD
    })
    materials;

    handleSearchKeyChange(event) {
        this.filters.searchKey = event.target.value;
        this.delayedFireFilterChangeEvent();
    }

    handleMaxPriceChange(event) {
        const maxPrice = event.target.value;
        this.filters.maxPrice = maxPrice;
        this.delayedFireFilterChangeEvent();
    }

    handleCheckboxChange(event) {
        if (!this.filters.categories) {
            // Lazy initialize filters with all values initially set
            this.filters.categories = this.categories.data.values.map(
                (item) => item.value
            );
            this.filters.levels = this.levels.data.values.map(
                (item) => item.value
            );
            this.filters.materials = this.materials.data.values.map(
                (item) => item.value
            );
            // Year__c is Number-typed: keep filter values numeric so the
            // Apex `Year__c IN :years` (Decimal[]) predicate matches correctly
            this.filters.years = this.years.data.values.map(
                (item) => item.value
            );
        }
        const filterName = event.target.dataset.filter;
        const isYearFilter = filterName === 'years';
        const value = isYearFilter
            ? Number(event.target.dataset.value)
            : event.target.dataset.value;
        const filterArray = this.filters[filterName];
        if (event.target.checked) {
            if (!filterArray.includes(value)) {
                filterArray.push(value);
            }
        } else {
            this.filters[filterName] = filterArray.filter(
                (item) => item !== value
            );
        }
        // Published ProductsFiltered message
        publish(this.messageContext, PRODUCTS_FILTERED_MESSAGE, {
            filters: this.filters
        });
    }

    delayedFireFilterChangeEvent() {
        // Debouncing this method: Do not actually fire the event as long as this function is
        // being called within a delay of DELAY. This is to avoid a very large number of Apex
        // method calls in components listening to this event.
        window.clearTimeout(this.delayTimeout);
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this.delayTimeout = setTimeout(() => {
            // Published ProductsFiltered message
            publish(this.messageContext, PRODUCTS_FILTERED_MESSAGE, {
                filters: this.filters
            });
        }, DELAY);
    }
}
