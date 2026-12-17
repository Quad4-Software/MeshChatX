// SPDX-License-Identifier: 0BSD

export function getGuideContent() {
    const b = "`";
    return `-∿
<

${b}c${b}!Hello!${b}! This is output from ${b}*micron${b}*
Micron generates formatted text for your terminal
${b}a


-∿
<


Nomad Network supports a simple and functional markup language called ${b}*micron${b}*. If you are familiar with ${b}*markdown${b}* or ${b}*HTML${b}*, you will feel right at home writing pages with micron.

With micron you can easily create structured documents and pages with formatting, colors, glyphs and icons, ideal for display in terminals.

>Table of Contents

 ${b}F44f${b}_${b}[A Few Demo Outputs${b}#a-few-demo-outputs]${b}_${b}f
 ${b}F44f${b}_${b}[Micron Tags${b}#micron-tags]${b}_${b}f
 ${b}F44f${b}_${b}[Colors${b}#colors]${b}_${b}f
 ${b}F44f${b}_${b}[Page Foreground and Background Colors${b}#page-foreground-and-background-colors]${b}_${b}f
 ${b}F44f${b}_${b}[Links${b}#links]${b}_${b}f
 ${b}F44f${b}_${b}[Anchors${b}#anchors]${b}_${b}f
 ${b}F44f${b}_${b}[Tables${b}#tables]${b}_${b}f
 ${b}F44f${b}_${b}[Images${b}#images]${b}_${b}f
 ${b}F44f${b}_${b}[Fields & Requests${b}#fields-requests]${b}_${b}f
 ${b}F44f${b}_${b}[Comments${b}#comments]${b}_${b}f
 ${b}F44f${b}_${b}[Partials${b}#partials]${b}_${b}f
 ${b}F44f${b}_${b}[Folding Headings${b}#folding-headings]${b}_${b}f
 ${b}F44f${b}_${b}[Literals${b}#literals]${b}_${b}f

>>Recommendations and Requirements

While micron can output formatted text to even the most basic terminal, there's a few capabilities your terminal ${b}*must${b}* support to display micron output correctly, and some that, while not strictly necessary, make the experience a lot better.

Formatting such as ${b}_underline${b}_, ${b}!bold${b}! or ${b}*italics${b}* will be displayed if your terminal supports it.

If you are having trouble getting micron output to display correctly, try using ${b}*gnome-terminal${b}* or ${b}*alacritty${b}*, which should work with all formatting options out of the box. Most other terminals will work fine as well, but you might have to change some settings to get certain formatting to display correctly.

>>>Encoding

All micron sources are intepreted as UTF-8, and micron assumes it can output UTF-8 characters to the terminal. If your terminal does not support UTF-8, output will be faulty.

>>>Colors

Shading and coloring text and backgrounds is integral to micron output, and while micron will attempt to gracefully degrade output even to 1-bit terminals, you will get the best output with terminals supporting at least 256 colors. True-color support is recommended.

>>>Terminal Font

While any unicode capable font can be used with micron, it's highly recommended to use a ${b}*"Nerd Font"${b}* (see https://www.nerdfonts.com/), which will add a lot of extra glyphs and icons to your output.

> A Few Demo Outputs

${b}F222${b}Bddd

${b}cWith micron, you can control layout and presentation
${b}a

${b}${b}

${b}B33f

You can change background ...

${b}${b}

${b}B393

${b}r${b}F320... and foreground colors${b}f
${b}a

${b}b

If you want to make a break, horizontal dividers can be inserted. They can be plain, like the one below this text, or you can style them with unicode characters and glyphs, like the wavy divider in the beginning of this document.

-

${b}cText can be ${b}_underlined${b}_, ${b}!bold${b}! or ${b}*italic${b}*.

You can also ${b}_${b}*${b}!B5d5${b}F222combine${b}f${b}b${b}_ ${b}_${b}Ff00f${b}Ff80o${b}Ffd0r${b}F9f0m${b}F0f2a${b}F0fdt${b}F07ft${b}F43fi${b}F70fn${b}Fe0fg${b}${b} for some fabulous effects.
${b}a


>>>Sections and Headings

You can define an arbitrary number of sections and sub sections, each with their own named headings. Text inside sections will be automatically indented.

-

If you place a divider inside a section, it will adhere to the section indents.

>>>>>
If no heading text is defined, the section will appear as a sub-section without a header. This can be useful for creating indented blocks of text, like this one.

>Micron tags

Tags are used to format text with micron. Some tags can appear anywhere in text, and some must appear at the beginning of a line. If you need to write text that contains a sequence that would be interpreted as a tag, you can escape it with the character \\.

In the following sections, the different tags will be introduced. Any styling set within micron can be reset to the default style by using the special \\${b}\\${b} tag anywhere in the markup, which will immediately remove any formatting previously specified.

>>Alignment

To control text alignment use the tag \\${b}c to center text, \\${b}l to left-align, \\${b}r to right-align, and \\${b}a to return to the default alignment of the document. Alignment tags must appear at the beginning of a line. Here is an example:

${b}Faaa
${b}=
${b}cThis line will be centered.
So will this.
${b}aThe alignment has now been returned to default.
${b}rThis will be aligned to the right
${b}${b}
${b}=
${b}${b}

The above markup produces the following output:

${b}Faaa${b}B333

${b}cThis line will be centered.
So will this.

${b}aThe alignment has now been returned to default.

${b}rThis will be aligned to the right

${b}${b}


>>Formatting

Text can be formatted as ${b}!bold${b}! by using the \\${b}! tag, ${b}_underline${b}_ by using the \\${b}_ tag and ${b}*italic${b}* by using the \\${b}* tag.

Here's an example of formatting text:

${b}Faaa
${b}=
We shall soon see ${b}!bold${b}! paragraphs of text decorated with ${b}_underlines${b}_ and ${b}*italics${b}*. Some even dare ${b}!${b}*${b}_combine${b}${b} them!
${b}=
${b}${b}

The above markup produces the following output:

${b}Faaa${b}B333

We shall soon see ${b}!bold${b}! paragraphs of text decorated with ${b}_underlines${b}_ and ${b}*italics${b}*. Some even dare ${b}!${b}*${b}_combine${b}!${b}*${b}_ them!

${b}${b}


>>Sections

To create sections and subsections, use the > tag. This tag must be placed at the beginning of a line. To specify a sub-section of any level, use any number of > tags. If text is placed after a > tag, it will be used as a heading.

Here is an example of sections:

${b}Faaa
${b}=
>High Level Stuff
This is a section. It contains this text.

>>Another Level
This is a sub section.

>>>Going deeper
A sub sub section. We could continue, but you get the point.

>>>>
Wait! It's worth noting that we can also create sections without headings. They look like this.
${b}=
${b}${b}

The above markup produces the following output:

${b}Faaa${b}B333
>High Level Stuff
This is a section. It contains this text.

>>Another Level
This is a sub section.

>>>Going deeper
A sub sub section. We could continue, but you get the point.

>>>>
Wait! It's worth noting that we can also create sections without headings. They look like this.
${b}${b}


>>Folding Headings

You can make any heading collapsible by prefixing the line with \${b}+> for an expanded section or \${b}-> for a collapsed one. Use \${b}#!fold glyph_open [glyph_closed] to customise the disclosure glyph.

Here is an example:

${b}Faaa
${b}=
+> Open by default
This content is visible.

-> Collapsed by default
This content is hidden until expanded.

#!fold v >
${b}=
${b}${b}


>Colors

Foreground colors can be specified with the \\${b}F tag, followed by three hexadecimal characters. To return to the default foreground color, use the \\${b}f tag. Background color is specified in the same way, but by using the \\${b}B and \\${b}b tags.

Here's a few examples:

${b}Faaa
${b}=
You can use ${b}B5d5${b}F222 color ${b}f${b}b ${b}Ff00f${b}Ff80o${b}Ffd0r${b}F9f0m${b}F0f2a${b}F0fdt${b}F07ft${b}F43fi${b}F70fn${b}Fe0fg${b}f for some fabulous effects.
${b}=
${b}${b}

The above markup produces the following output:

${b}Faaa${b}B333

You can use ${b}B5d5${b}F222 color ${b}f${b}B333 ${b}Ff00f${b}Ff80o${b}Ffd0r${b}F9f0m${b}F0f2a${b}F0fdt${b}F07ft${b}F43fi${b}F70fn${b}Fe0fg${b}f for some fabulous effects.

${b}${b}


>Page Foreground and Background Colors

To specify a background color for the entire page, place the ${b}#!bg=X${b} header on one of the first lines of your page, where ${b}X${b} is the color you want to use, for example ${b}444${b}. If you're also using the cache control header, the background specifier must come ${b}*after${b}* the cache control header. Likewise, you can specify the default text color by using the ${b}#!fg=X${b} header.

>Links

Links to pages, files or other resources can be created with the \\${b}[ tag, which should always be terminated with a closing ]. You can create links with and without labels, it is up to you to control the formatting of links with other tags. Although not strictly necessary, it is good practice to at least format links with underlining.

Here's a few examples:

${b}Faaa
${b}=
Here is a link without any label: ${b}[72914442a3689add83a09a767963f57c:/page/index.mu]

This is a ${b}[labeled link${b}72914442a3689add83a09a767963f57c:/page/index.mu] to the same page, but it's hard to see if you don't know it

Here is ${b}F00a${b}_${b}[a more visible link${b}72914442a3689add83a09a767963f57c:/page/index.mu]${b}_${b}f
${b}=
${b}${b}

The above markup produces the following output:

${b}Faaa${b}B333

Here is a link without any label: ${b}[72914442a3689add83a09a767963f57c:/page/index.mu]

This is a ${b}[labeled link${b}72914442a3689add83a09a767963f57c:/page/index.mu] to the same page, but it's hard to see if you don't know it

Here is ${b}F00f${b}_${b}[a more visible link${b}72914442a3689add83a09a767963f57c:/page/index.mu]${b}_${b}f

${b}${b}

When links like these are displayed in the built-in browser, clicking on them or activating them using the keyboard will cause the browser to load the specified URL.

>Anchors

Anchors let you create jump points within a single page similar to anchors in HTML. You declare a position in the page with a name, then link to it from anywhere on the same page.

>>Auto-anchors from headers

Every section heading you write also becomes an anchor automatically. The anchor name is the heading text after ${b}*slugifying${b}*: lowercased, with any run of non-alphanumeric characters replaced by a single hyphen, and leading or trailing hyphens stripped. So ${b}*>Hello World${b}* becomes the anchor ${b}*hello-world${b}*, and ${b}*>Introduction & Setup${b}* becomes ${b}*introduction-setup${b}*.

>>Explicit anchors

If you want an anchor that isn't tied to a heading, place one anywhere in your text with the \\${b}: tag, followed by a name. Names may contain the characters ${b}*A-Z${b}*, ${b}*a-z${b}*, ${b}*0-9${b}*, ${b}*_${b}* and ${b}*-${b}*, and end at any other character (a space, a newline, or punctuation).

The anchor itself takes up no space and does not render. It's just a position marker. An explicit anchor declared on an otherwise empty line binds to that line's position.

${b}Faaa
${b}=
${b}:install-notes
Some installation notes for the user.

You can also drop one mid-line. Example: see ${b}:tip-3${b} below for caveats.
${b}=
${b}${b}

>>Linking to an anchor

Reuse the standard link syntax, with a ${b}*#${b}*-prefixed URL:

${b}Faaa
${b}=
${b}[Jump to Install Notes${b}#install-notes]
${b}=
${b}${b}

When the user activates the link the browser scrolls the current page to the anchor's row.

>>Jumping to the next section

If the URL is just ${b}*#${b}* with no name after it, the link jumps to the next \\${b}> header that appears after the link's own position in the document. This is convenient for "Continue" buttons after a long paragraph, without having to name every section:

${b}Faaa
${b}=
${b}[Continue${b}#]
${b}=
${b}${b}

>>Anchors in external links

If you want to link to an anchor on another page, you can include it as a request variable:

${b}Faaa
${b}=
${b}[Conclusion${b}a8d24177d946de4f1f0a0fe1af9a1338:/page/document.mu${b}anchor=conclusion]
${b}=
${b}${b}

>>Notes on namespaces and collisions

Auto-anchors from headings and explicit \\${b}: anchors share a single namespace per page. If an explicit anchor collides with a heading slug, the first one declared is where it will jump to.

>Tables

You can include rendered tables by enclosing them in \\${b}t tags. Optionally, you can also specify alignment and max rendering width by adding these properties to the opening \\${b}t tag, like \\${b}tc30. Here's an example:

${b}t
| Name | Price | Qty |
| ---- | :---: | --: |
| ${b}F3a3Apple${b}f | Free | ${b}!5${b}! |
| Orange | Ask, nicely | 3 |
${b}t

>Images

Pages can embed images hosted on the node under ${b}*media/*${b}* or ${b}*file/*${b}*. In this editor you can drop an image onto the editor pane, paste it from the clipboard, or use the image button in the toolbar. The editor stores the file locally, inserts the markup for you and shows a live preview.

Here's an example of the markup:

${b}Faaa
${b}=
${b}[A photo${b}:/media/photo.png${b}img=1]
${b}=
${b}${b}

The ${b}!alt${b}! text before the second backtick is required. Options can be added in a final field, separated by semicolons: ${b}!w=${b}! and ${b}!h=${b}! for a size hint in columns or percent (w=25%, w=40), ${b}!a=${b}! for alignment (${b}!l${b}!, ${b}!c${b}!, ${b}!r${b}!), ${b}!s=${b}! for the byte size, ${b}!k=${b}! for a cache key and ${b}!profile=${b}! for a serving profile.

${b}Faaa
${b}=
${b}[A photo${b}:/media/photo.png${b}img=1;w=400;h=300;a=c;s=18088]
${b}=
${b}${b}

Images under ${b}*media/*${b}* are converted to WebP by the node when served. Under ${b}*file/*${b}* they must already be WebP. When you publish a page, the editor also uploads the referenced local images to the mesh server.

>Fields & Requests

Nomad Network let's you use simple input fields for submitting data to node-side applications. Submitted data, along with other session variables will be available to the node-side script / program as environment variables.

>>Request Links

Links can contain request variables and a list of fields to submit to the node-side application. You can include all fields on the page, only specific ones, and any number of request variables. To simply submit all fields on a page to a specified node-side page, create a link like this:

${b}Faaa
${b}=
${b}[Submit Fields${b}:/page/fields.mu${b}*]
${b}=
${b}${b}

Note the ${b}!*${b}! following the extra ${b}!\\${b}${b}! at the end of the path. This ${b}!*${b}! denotes ${b}*all fields${b}*. You can also specify a list of fields to include:

${b}Faaa
${b}=
${b}[Submit Fields${b}:/page/fields.mu${b}username|auth_token]
${b}=
${b}${b}

If you want to include pre-set variables, you can do it like this:

${b}Faaa
${b}=
${b}[Query the System${b}:/page/fields.mu${b}username|auth_token|action=view|amount=64]
${b}=
${b}${b}

>> Fields

Here's an example of creating a field. We'll create a field named ${b}!user_input${b}! and fill it with the text ${b}!Pre-defined data${b}!. Note that we are using background color tags to make the field more visible to the user:

${b}Faaa
${b}=
A simple input field: ${b}B444${b}<user_input${b}Pre-defined data>${b}b
${b}=
${b}${b}

You must always set a field ${b}*name${b}*, but you can of course omit the pre-defined value of the field:

${b}Faaa
${b}=
An empty input field: ${b}B444${b}<demo_empty${b}>${b}b
${b}=
${b}${b}

You can set the size of the field like this:

${b}Faaa
${b}=
A sized input field:  ${b}B444${b}<16|with_size${b}>${b}b
${b}=
${b}${b}

It is possible to mask fields, for example for use with passwords and similar:

${b}Faaa
${b}=
A masked input field: ${b}B444${b}<!|masked_demo${b}hidden text>${b}b
${b}=
${b}${b}

And you can of course control all parameters at the same time:

${b}Faaa
${b}=
Full control: ${b}B444${b}<!32|all_options${b}hidden text>${b}b
${b}=
${b}${b}

Collecting the above markup produces the following output:

${b}Faaa${b}B333

A simple input field: ${b}B444${b}<user_input${b}Pre-defined data>${b}B333

An empty input field: ${b}B444${b}<demo_empty${b}>${b}B333

A sized input field:  ${b}B444${b}<16|with_size${b}>${b}B333

A masked input field: ${b}B444${b}<!|masked_demo${b}hidden text>${b}B333

Full control: ${b}B444${b}<!32|all_options${b}hidden text>${b}B333
${b}b
>>> Checkboxes

In addition to text fields, Checkboxes are another way of submitting data. They allow the user to make a single selection or select multiple options.

${b}Faaa
${b}=
${b}<?|field_name|value${b}>${b}b Label Text${b}
${b}=
When the checkbox is checked, it's field will be set to the provided value. If there are multiple checkboxes that share the same field name, the checked values will be concatenated when they are sent to the node by a comma.
${b}${b}

${b}B444${b}<?|sign_up|1${b}>${b}b Sign me up${b}

You can also pre-check both checkboxes and radio groups by appending a |* after the field value.

${b}B444${b}<?|checkbox|1|*${b}>${b}b Pre-checked checkbox${b}

>>> Radio groups

Radio groups are another input that lets the user chose from a set of options. Unlike checkboxes, radio buttons with the same field name are mutually exclusive.

Example:

${b}=
${b}B900${b}<^|color|Red${b}>${b}b  Red

${b}B090${b}<^|color|Green${b}>${b}b Green

${b}B009${b}<^|color|Blue${b}>${b}b Blue
${b}=

will render:

${b}B900${b}<^|color|Red${b}>${b}b  Red

${b}B090${b}<^|color|Green${b}>${b}b Green

${b}B009${b}<^|color|Blue${b}>${b}b Blue

In this example, when the data is submitted, ${b}B444${b} field_color${b}b will be set to whichever value from the list was selected.

${b}${b}

>Comments

You can insert comments that will not be displayed in the output by starting a line with the # character.

Here's an example:

${b}Faaa
${b}=
# This line will not be displayed
This line will
${b}=
${b}${b}

The above markup produces the following output:

${b}Faaa${b}B333

# This line will not be displayed
This line will

${b}${b}


>Partials

You can include partials in pages, which will load asynchronously once the page itself has loaded.

${b}Faaa
${b}=
${b}{f64a846313b874ee4a357040807f8c77:/page/partial_1.mu}
${b}=
${b}${b}

It's also possible to set an auto-refresh interval for partials. Omit or set to 0 to disable. The following partial will update every 10 seconds.

${b}Faaa
${b}=
${b}{f64a846313b874ee4a357040807f8c77:/page/refreshing_partial.mu${b}10}
${b}=
${b}${b}

You can include field values and variables in partial updates, and by setting the ${b}pid${b} variable, you can create links that update one or more specific partials.

${b}Faaa
${b}=
Name: ${b}B444${b}<user_name${b}>${b}b

${b}F38a${b}[Say hello${b}p:32]${b}f

${b}{f64a846313b874e84a357039807f8c77:/page/hello_partial.mu${b}0${b}pid=32|user_name}
${b}=
${b}${b}

>Literals

To display literal content, for example source-code, or blocks of text that should not be interpreted by micron, you can use literal blocks, specified by the \\${b}= tag.

-

${b}=
`;
}
