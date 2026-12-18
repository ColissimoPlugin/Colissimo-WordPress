var $affectMethodDiv;

jQuery(function ($) {
    function lpcScheduleTokenRefresh(delay) {
        window.setTimeout(
            function () {
                fetch(
                    lpcPickUpSelection.baseAjaxUrl,
                    {
                        method: 'POST',
                        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
                        body: new URLSearchParams({action: 'lpc_pickup_widget_token'})
                    }
                ).then(function (response) {
                    return response.json();
                }).then(function (response) {
                    if (response.type !== 'success') {
                        return;
                    }

                    if (window.lpc_widget_info) {
                        window.lpc_widget_info.token = response.data.token;
                    }

                    lpcScheduleTokenRefresh(response.data.remainingTime * 1000);
                }).catch(function (error) {
                    console.error('Error refreshing the pickup widget token:', error);
                });
            },
            delay
        );
    }

    function lpcSaveSelectedRelay(point, retryOnError) {
        const $errorDiv = $('#lpc_layer_error_message');

        $.ajax({
            url: lpcPickUpSelection.pickUpSelectionUrl,
            type: 'POST',
            dataType: 'json',
            data: {
                lpc_pickUpInfo: point
            },
            success: function (response) {
                if (response.type === 'success') {
                    $errorDiv.hide();
                    $('#lpc_pick_up_info').replaceWith(response.html);
                    if (window.lpcBlockChangeContent) {
                        window.lpcBlockChangeContent(response.html);
                    }
                    $('body').trigger('update_checkout');
                } else {
                    $errorDiv.html(response.message);
                    $errorDiv.show();
                }
            },
            error: function (xhr, status, error) {
                if (retryOnError) {
                    lpcSaveSelectedRelay(point, false);
                } else {
                    $errorDiv.html(`<span style="color: orange;">${lpcPickUpSelection.errorSavingRelay}</span>`);
                    $errorDiv.show();
                    console.error('Error saving relay point:', status, error);
                }
            }
        });
    }

    window.lpc_callback = function (point) {
        $('.lpc-modal .modal-close').trigger('click');

        if ($affectMethodDiv.length === 0) {
            lpcSaveSelectedRelay(point, true);
        } else {
            $affectMethodDiv.find('input[name="lpc_order_affect_relay_informations"]').val(JSON.stringify(point));
            $affectMethodDiv.find('.lpc_order_affect_relay_information_displayed')
                            .empty()
                            .append(document.createTextNode(point['nom'] + ' (' + point['identifiant'] + ')'))
                            .append('<br>')
                            .append(document.createTextNode(point['adresse1']))
                            .append('<br>')
                            .append(document.createTextNode(point['codePostal'] + ' ' + point['localite']));
        }
    };

    // On the block checkout, the address is only up to date in the cart store, not in the PHP-rendered widget info
    function lpcBlockAddressParams() {
        const address = window.wp?.data?.select('wc/store/cart')?.getCustomerData()?.shippingAddress;

        if (!address) {
            return {};
        }

        const params = {};

        const street = address.address_1.replace(/’/g, '\'');
        if (street.length) {
            params.ceAddress = street;
        }

        // Remove every unsupported character for the Colissimo API
        const zipCode = address.postcode.replace(/[^0-9a-zA-Z]/g, '');
        if (zipCode.length) {
            params.ceZipCode = zipCode;
        }

        const town = address.city.replace(/’/g, '\'');
        if (town.length) {
            params.ceTown = town;
        }

        if (address.country.length) {
            params.ceCountry = address.country;
        }

        return params;
    }

    $(document).on('click', '.lpc_pick_up_widget_show_map', function (e) {
        e.preventDefault();

        $affectMethodDiv = $(this).closest('.lpc_order_affect_available_methods');

        LpcModal({
            template: 'lpc_pick_up_widget_container'
        });

        const colissimoParams = {
            callBackFrame: 'lpc_callback'
        };

        $.extend(colissimoParams, window.lpc_widget_info);

        if ($(this).attr('data-lpc-isgutenberg') === '1') {
            $.extend(colissimoParams, lpcBlockAddressParams());
        }

        $('#lpc_widget_container').frameColissimoOpen(colissimoParams);

        // We need to close the widget to be able to open it again
        $('.lpc-modal .modal-close').on('click', function () {
            let container = $('#lpc_widget_container');
            if (container.length > 0) {
                try {
                    container.frameColissimoClose();
                } catch (e) {
                    console.error(e);
                }
            }
        });
    });

    // lpcPickUpSelection not available on the admin order page
    if (typeof lpcPickUpSelection !== 'undefined' && typeof lpcPickUpSelection.tokenRemainingTime !== 'undefined') {
        lpcScheduleTokenRefresh(parseInt(lpcPickUpSelection.tokenRemainingTime, 10) * 1000);
    }
});
