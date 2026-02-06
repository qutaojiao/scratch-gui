import bindAll from 'lodash.bindall';
import React from 'react';
import ReactDOM from 'react-dom';
import PropTypes from 'prop-types';
import {defineMessages, intlShape, injectIntl} from 'react-intl';
import {connect} from 'react-redux';
import log from '../lib/log';
import sharedMessages from './shared-messages';
import FileSystemAPI from './tw-filesystem-api';
import {setFileHandle} from '../reducers/tw';

import {
    LoadingStates,
    getIsLoadingUpload,
    getIsShowingWithoutId,
    onLoadedProject,
    requestProjectUpload,
    getIsShowingProject
} from '../reducers/project-state';
import {setProjectTitle} from '../reducers/project-title';
import {
    openLoadingProject,
    closeLoadingProject
} from '../reducers/modals';
import {
    closeFileMenu
} from '../reducers/menus';

const messages = defineMessages({
    loadError: {
        id: 'tw.loadError',
        defaultMessage: 'Could not load project: {error}',
        description: 'An error that displays when a local project file fails to load.'
    }
});

/**
 * Higher Order Component to provide behavior for loading local project files into editor.
 * @param {React.Component} WrappedComponent the component to add project file loading functionality to
 * @returns {React.Component} WrappedComponent with project file loading functionality added
 *
 * <SBFileUploaderHOC>
 *     <WrappedComponent />
 * </SBFileUploaderHOC>
 */

// 默认全局变量
var _projectTitle = "";
var userInfo = JSON.parse(localStorage.getItem('userData')) || {
    "user_id": -1,
    "user_name": "游客",
    "email": "guest@makersns.com",
    "group_id": 0,
    "avatar": "assets/images/user/07.jpg"
};
// 是否是嵌入模式:false true
var embedMode = window.location.href.includes("embed.html");
// 是否加载上一次编辑的程序
var loadEditingID;

// 初始化项目信息的变量
var _project_title = "";
var _project_description = "";
var _project_langsel = "game";      //类型
var _project_difficulty = "";   //困难程度
var _project_tags = "";     //标签
var _project_reprint = true;   //是否可转载


const SBFileUploaderHOC = function (WrappedComponent) {
    class SBFileUploaderComponent extends React.Component {
        constructor (props) {
            super(props);
            bindAll(this, [
                'createFileObjects',
                'getProjectTitleFromFilename',
                'handleFinishedLoadingUpload',
                'handleStartSelectingFileUpload',
                'handleChange',
                'onload',
                'removeFileObjects',
                'loadProject',
                // 'loadDefaultProject',
                'loadYunProject'
            ]);

            // tw: We have multiple instances of this HOC alive at a time. This flag fixes issues that arise from that.
            this.expectingFileUploadFinish = false;
            console.log("加载云端程序")
            this.loadYunProject();
        }
        componentDidUpdate(prevProps) {
            console.log(11112)
            if (this.props.isLoadingUpload && !prevProps.isLoadingUpload && this.expectingFileUploadFinish) {
                this.handleFinishedLoadingUpload(); // cue step 5 below
            }
        }


        componentWillUnmount() {
            console.log(11113)
            this.removeFileObjects();
        }
        // step 1: this is where the upload process begins
        handleStartSelectingFileUpload() {
            console.log(11114)
            this.expectingFileUploadFinish = true;
            this.createFileObjects(); // go to step 2
        }
        // step 2: create a FileReader and an <input> element, and issue a
        // pseudo-click to it. That will open the file chooser dialog.
        createFileObjects() {
            console.log(11115)
            // redo step 7, in case it got skipped last time and its objects are
            // still in memory
            this.removeFileObjects();
            // create fileReader
            this.fileReader = new FileReader();

            console.log("fileReader=");
            console.log(this.fileReader);

            this.fileReader.onload = this.onload;

            // tw: Use FS API when available
            if (FileSystemAPI.available()) {
                (async () => {
                    try {
                        const handle = await FileSystemAPI.showOpenFilePicker();
                        const file = await handle.getFile();

                        console.log("a文件：");
                        console.log(handle);
                        console.log(file);

                        this.handleChange({
                            target: {
                                files: [file],
                                handle: handle
                            }
                        });

                    } catch (err) {
                        // If the user aborted it, that's not an error.
                        if (err && err.name === 'AbortError') {
                            return;
                        }
                        // eslint-disable-next-line no-console
                        console.error(err);
                    }
                })();
            } else {
                // create <input> element and add it to DOM
                this.inputElement = document.createElement('input');
                this.inputElement.accept = '.sb,.sb2,.sb3';
                this.inputElement.style = 'display: none;';
                this.inputElement.type = 'file';
                this.inputElement.onchange = this.handleChange; // connects to step 3
                document.body.appendChild(this.inputElement);
                // simulate a click to open file chooser dialog
                this.inputElement.click();
            }
        }
        // step 3: user has picked a file using the file chooser dialog.
        // We don't actually load the file here, we only decide whether to do so.
        handleChange(e) {
            console.log(11116)
            const {
                intl,
                isShowingWithoutId,
                loadingState,
                projectChanged,
                userOwnsProject
            } = this.props;
            const thisFileInput = e.target;
            if (thisFileInput.files) { // Don't attempt to load if no file was selected
                this.fileToUpload = thisFileInput.files[0];

                // If user owns the project, or user has changed the project,
                // we must confirm with the user that they really intend to
                // replace it. (If they don't own the project and haven't
                // changed it, no need to confirm.)
                let uploadAllowed = true;
                if (userOwnsProject || (projectChanged && isShowingWithoutId)) {
                    uploadAllowed = confirm( // eslint-disable-line no-alert
                        intl.formatMessage(sharedMessages.replaceProjectWarning)
                    );
                }
                if (uploadAllowed) {
                    // Don't update file handle until after confirming replace.
                    const handle = thisFileInput.handle;
                    if (handle) {
                        if (this.fileToUpload.name.endsWith('.sb3')) {
                            this.props.onSetFileHandle(handle);
                        } else {
                            this.props.onSetFileHandle(null);
                        }
                    }

                    // cues step 4
                    this.props.requestProjectUpload(loadingState);
                } else {
                    // skips ahead to step 7
                    this.removeFileObjects();
                }
                this.props.closeFileMenu();
            }
        }
        // step 4 is below, in mapDispatchToProps

        // step 5: called from componentDidUpdate when project state shows
        // that project data has finished "uploading" into the browser
        handleFinishedLoadingUpload() {
            this.expectingFileUploadFinish = false;
            if (this.fileToUpload && this.fileReader) {
                // begin to read data from the file. When finished,
                // cues step 6 using the reader's onload callback
                this.fileReader.readAsArrayBuffer(this.fileToUpload);
            } else {
                this.props.cancelFileUpload(this.props.loadingState);
                // skip ahead to step 7
                this.removeFileObjects();
            }
        }
        // used in step 6 below
        getProjectTitleFromFilename(fileInputFilename) {
            if (!fileInputFilename) return '';
            // only parse title with valid scratch project extensions
            // (.sb, .sb2, and .sb3)
            const matches = fileInputFilename.match(/^(.*)\.sb[23]?$/);
            if (!matches) return '';
            return matches[1].substring(0, 100); // truncate project title to max 100 chars
        }
        // step 6: attached as a handler on our FileReader object; called when
        // file upload raw data is available in the reader
        onload() {


            console.log(this.fileReader);

            if (this.fileReader) {
                this.props.onLoadingStarted();
                const filename = this.fileToUpload && this.fileToUpload.name;

                console.log("读取文件信息");
                console.log(this.fileToUpload);

                let loadingSuccess = false;
                // tw: stop when loading new project
                this.props.vm.stop();
                this.props.vm.loadProject(this.fileReader.result)
                    .then(() => {
                        if (filename) {
                            const uploadedProjectTitle = this.getProjectTitleFromFilename(filename);
                            this.props.onSetProjectTitle(uploadedProjectTitle);
                        }
                        this.props.vm.renderer.draw();
                        loadingSuccess = true;
                    })
                    .catch(error => {
                        log.warn(error);
                        // eslint-disable-next-line no-alert
                        alert(this.props.intl.formatMessage(messages.loadError, {
                            error: `${error}`
                        }));
                    })
                    .then(() => {
                        this.props.onLoadingFinished(this.props.loadingState, loadingSuccess);
                        // go back to step 7: whether project loading succeeded
                        // or failed, reset file objects
                        this.removeFileObjects();
                    });
            }
        }

        // 加载云端项目
        async loadYunProject() {
            const result = new URLSearchParams(location.search);

            let _this = this;

            console.log("加载云端程序222");

            // // 获取localStorage中的用户信息
            // userInfo = JSON.parse(localStorage.getItem('userData'));

            let _userId = '';
            if (userInfo) {
                _userId = userInfo.id;

                // 进一步处理 groupId
            } else {
                console.log("未登录");
                // 处理 groupData 不存在的情况
            }

            _projectTitle = result.get('id');
            let _codeType = result.get('code_type');

            console.log(userInfo);

            // console.log(result.get('code_type'));
            // console.log(result.get('user_id'));
            // console.log(result.get('project_title'));



            console.log("_projectTitle=");
            console.log(_projectTitle);

            // 从 localStorage 获取正在编辑中的项目id
            var editingID = localStorage.getItem("editingID");


            // 如果没有_projectTitle则只加载默认的程序
            if (_projectTitle != null) {
                console.log("加载用户程序");
            } else if (editingID != null) {
                // 获取当前窗口的父级iframe
                var parentIframe = window.parent;

                // 检测父级iframe的id是否等于"embed"
                if (parentIframe && parentIframe.document.getElementById("embed")) {
                    // 父级iframe的id等于"embed"
                    // console.log("父级iframe的id等于'embed'");
                } else {
                    // 父级iframe的id不等于"embed"或没有父级iframe
                    // console.log("父级iframe的id不等于'embed'");

                    loadEditingID = await showConfirmationDialog();
                    console.log(loadEditingID);
                    if (loadEditingID) {
                        console.log('用户选择加载上次编辑的程序');
                        showButtons();

                        // 待修改成后端请求读取文件的方式，文件直接读取不安全
                        // _this.loadProject(`https://static.qutaojiao.com/scratch/user/${editingID}.sb3`);
                        // return;
                        _projectTitle = editingID;
                    } else {
                        console.log("加载默认程序");
                        showButtons();
                        // 在关闭页面时删除存储的值
                        localStorage.removeItem("editingID");
                        _this.loadProject(`https://static.qutaojiao.com/scratch/user/default.sb3`);
                        return;
                    }
                }
            } else {
                console.log("加载默认程序");
                // this.loadDefaultProject();
                return;
            }


            // tw: stop when loading new project
            console.log("加载项目");


            // 获取 token
            const token = localStorage.getItem('token') || '';

            const options = {
                async: true,
                crossDomain: true,
                method: 'GET',
                mimeType: "multipart/form-data",
                headers: {
                    Authorization: 'Bearer ' + token
                }
                // headers: {'content-type': 'multipart/form-data; boundary=---011000010111000001101001'}
            };

            // options.body = form;

            fetch(`https://gp.qutaojiao.com/api/get_scratch.php?action=get&post_id=${_projectTitle}`, options)
                .then(response => response.json())
                .then(function (response) {
                    // let r=JSON.parse(response);
                    let authorID = response.author_id;
                    // 获取localStorage中的用户信息
                    console.log(response);

                    if (response.status == "success") {
                        console.log("user_id", userInfo);
                        // console.log("user_id",userInfo.user_id);
                        if (!embedMode) {
                            if (authorID == userInfo.user_id) {
                                // 将值存储在 localStorage 中
                                localStorage.setItem("editingID", response.message[0]._id.$oid);

                                // 设置获取的项目信息
                                _project_title = response.message[0].title || '';
                                _project_description = response.message[0].description || '';
                                _project_langsel = response.message[0].langsel || 'game';     //类型：动画、游戏、编程、音乐、其他的英文字符
                                _project_difficulty = response.message[0].difficulty || 'simple';
                                _project_tags = response.message[0].tag_id || '';

                                if (response.message[0].reprint !== undefined) {
                                    _project_reprint = response.message[0].reprint;
                                } else {
                                    _project_reprint = true;
                                }



                                // 设置标题
                                setProjectTitleUse(_project_title);


                                showButtons();
                            } else {
                                // 设置获取的项目信息
                                _project_title = response.message[0].title || '';
                                // 设置标题
                                setProjectTitleUse(_project_title);

                                hideButtons();
                            }
                        }

                        // 待修改成后端请求读取文件的方式，文件直接读取不安全
                        _this.loadProject(`https://static.qutaojiao.com/scratch/user/${response.message[0]._id.$oid}.sb3`);
                    } else {
                        // alert(response.message);
                        showToast(response.message, 0, 'rgb(255 0 0)'); // 需要手动关闭
                    }


                })
                .catch(err => console.log(err));

        }


        /**
         * 从指定的URL加载项目。
         *
         * @param {string} url - 项目文件的URL。
         * @return {Promise} 当项目加载完成时解析的Promise。
         */
        async loadProject(url) {
            let _this = this;
            // Fetch读取URL文件
            await fetch(url)
                .then(res => res.blob())
                .then(data => {
                    // const file = new File([data], '885318eb-ad83-44c4-afe3-d3bea0a0d2ab.sb3'); // 假设文件名为filename
                    // console.log("file=");
                    // console.log(file)
                    // FileReader读取文件数据
                    _this.removeFileObjects();
                    // create fileReader
                    const reader = new FileReader();

                    // console.log("fileReader2=");
                    // console.log(_this.fileReader);

                    reader.onload = () => {
                        if (reader) {
                            _this.props.onLoadingStarted();


                            let loadingSuccess = false;
                            // tw: stop when loading new project
                            _this.props.vm.stop();
                            _this.props.vm.loadProject(reader.result)
                                .then(() => {
                                    // if (filename) {
                                    // const uploadedProjectTitle = _this.getProjectTitleFromFilename(filename);
                                    // _this.props.onSetProjectTitle(uploadedProjectTitle);
                                    // }
                                    _this.props.vm.renderer.draw();
                                    loadingSuccess = true;
                                })
                                .catch(error => {
                                    log.warn(error);
                                    // eslint-disable-next-line no-alert
                                    alert(_this.props.intl.formatMessage(messages.loadError, {
                                        error: `${error}`
                                    }));
                                })
                                .then(() => {
                                    _this.props.onLoadingFinished('LOADING_VM_FILE_UPLOAD', true);
                                    // go back to step 7: whether project loading succeeded
                                    // or failed, reset file objects
                                    _this.removeFileObjects();
                                });
                        }
                    };
                    reader.readAsArrayBuffer(data);


                })
                .catch(error => console.error(error));
        }





        // step 7: remove the <input> element from the DOM and clear reader and
        // fileToUpload reference, so those objects can be garbage collected
        removeFileObjects() {
            if (this.inputElement) {
                this.inputElement.value = null;
                document.body.removeChild(this.inputElement);
            }
            this.inputElement = null;
            this.fileReader = null;
            this.fileToUpload = null;
        }
        render() {
            const {
                /* eslint-disable no-unused-vars */
                cancelFileUpload,
                closeFileMenu: closeFileMenuProp,
                isLoadingUpload,
                isShowingWithoutId,
                loadingState,
                onLoadingFinished,
                onLoadingStarted,
                onSetFileHandle,
                onSetProjectTitle,
                projectChanged,
                requestProjectUpload: requestProjectUploadProp,
                userOwnsProject,
                /* eslint-enable no-unused-vars */
                ...componentProps
            } = this.props;
            return (
                <React.Fragment>
                    <WrappedComponent
                        onStartSelectingFileUpload={this.handleStartSelectingFileUpload}
                        {...componentProps}
                    />
                </React.Fragment>
            );
        }
    }

    SBFileUploaderComponent.propTypes = {
        canSave: PropTypes.bool,
        cancelFileUpload: PropTypes.func,
        closeFileMenu: PropTypes.func,
        intl: intlShape.isRequired,
        isLoadingUpload: PropTypes.bool,
        isShowingProject: PropTypes.bool,
        isShowingWithoutId: PropTypes.bool,
        loadingState: PropTypes.oneOf(LoadingStates),
        onLoadingFinished: PropTypes.func,
        onLoadingStarted: PropTypes.func,
        onSetProjectTitle: PropTypes.func,
        projectChanged: PropTypes.bool,
        requestProjectUpload: PropTypes.func,
        userOwnsProject: PropTypes.bool,
        vm: PropTypes.shape({
            loadProject: PropTypes.func,
            stop: PropTypes.func
        }),
        onSetFileHandle: PropTypes.func
    };
    const mapStateToProps = (state, ownProps) => {
        const loadingState = state.scratchGui.projectState.loadingState;
        const user = state.session && state.session.session && state.session.session.user;
        return {
            isLoadingUpload: getIsLoadingUpload(loadingState),
            isShowingProject: getIsShowingProject(loadingState),
            isShowingWithoutId: getIsShowingWithoutId(loadingState),
            loadingState: loadingState,
            projectChanged: state.scratchGui.projectChanged,
            userOwnsProject: ownProps.authorUsername && user &&
                (ownProps.authorUsername === user.username),
            vm: state.scratchGui.vm
        };
    };
    const mapDispatchToProps = (dispatch, ownProps) => ({
        cancelFileUpload: loadingState => dispatch(onLoadedProject(loadingState, false, false)),
        closeFileMenu: () => dispatch(closeFileMenu()),
        // transition project state from loading to regular, and close
        // loading screen and file menu
        onLoadingFinished: (loadingState, success) => {
            dispatch(onLoadedProject(loadingState, ownProps.canSave, success));
            dispatch(closeLoadingProject());
            dispatch(closeFileMenu());
        },
        // show project loading screen
        onLoadingStarted: () => dispatch(openLoadingProject()),
        onSetProjectTitle: title => dispatch(setProjectTitle(title)),
        // step 4: transition the project state so we're ready to handle the new
        // project data. When this is done, the project state transition will be
        // noticed by componentDidUpdate()
        requestProjectUpload: loadingState => dispatch(requestProjectUpload(loadingState)),
        onSetFileHandle: fileHandle => dispatch(setFileHandle(fileHandle))
    });
    // Allow incoming props to override redux-provided props. Used to mock in tests.
    const mergeProps = (stateProps, dispatchProps, ownProps) => Object.assign(
        {}, stateProps, dispatchProps, ownProps
    );
    return injectIntl(connect(
        mapStateToProps,
        mapDispatchToProps,
        mergeProps
    )(SBFileUploaderComponent));
};

// 新增的代码
// 创建分支函数
function createFork() {
    const form = new FormData();
    form.append("action", "fork");
    form.append("post_id", _projectTitle);

    const options = {
        method: 'POST',
        headers: {
            Authorization: 'Bearer ' + localStorage.getItem('token'),
        },
        body: form
    };

    fetch('https://gp.qutaojiao.com/api/create_scratch.php', options)
        .then(response => response.json())
        .then(response => {
            console.log(response);
            if (response.status === "success") {
                const forkId = response.fork_id;
                const editorUrl = `editor.html?id=${forkId}`;
                window.onbeforeunload = null;   // 取消离开弹窗
                window.location.href = editorUrl;
            } else {
                if (response.message == '令牌失效，请重新登陆') {
                    if (confirm("令牌失效，需要重新登陆，是否继续？")) {
                        window.location.href = window.location.origin + "/sign-in.html?callback=" + window.location.href;
                    }
                } else if (response.message == '禁止创建分支') {
                    showToast('作者设置了禁止转载，请尊重原作者版权!', 2000, '#ff0000', '#ff0000', '#fff');
                } else {
                    showToast(response.message, 2000, '#ff0000', '#ff0000', '#fff');
                }
            }
        })
        .catch(err => console.error(err));
}

// 发布作品
function publish() {
    window.scratch.getProjectCover((file) => {
        const titleInput = document.getElementById("publish-title").value;
        const descriptionInput = document.getElementById("publish-description").value;
        const statusInput = document.querySelector('input[name="publish-status"]:checked').value;
        const categoryIdInput = document.getElementById("publish-category-id").value;
        const publishDifficultyInput = document.getElementById("publish-difficulty").value;
        const tagIdInput = document.getElementById("publish-tag-id").value;
        const reprintIdInput = document.getElementById("publish-reprint").checked;

        // 从 localStorage 获取正在编辑中的项目id
        var editingID = localStorage.getItem("editingID");

        if (editingID === null) {
            showToast('请先保存项目~', 2000, 'rgb(255 165 0)');
            return;
        }

        // 检查表单填写
        if (!titleInput) {
            // alert("请填写作品标题");
            showToast('请填写作品标题', 2000, 'rgb(255 165 0)'); // 3秒后自动关闭
            return;
        }
        if (!descriptionInput) {
            // alert("请填写作品描述");
            showToast('请填写作品描述', 2000, 'rgb(255 165 0)'); // 3秒后自动关闭
            return;
        }
        if (!statusInput) {
            // alert("请选择作品状态");
            showToast('请选择作品状态', 2000, 'rgb(255 165 0)'); // 3秒后自动关闭
            return;
        }
        if (!categoryIdInput) {
            // alert("请填写作品分类");
            showToast('请填写作品分类', 2000, 'rgb(255 165 0)'); // 3秒后自动关闭
            return;
        }
        if (!publishDifficultyInput) {
            showToast('请填写难易程度', 2000, 'rgb(255 165 0)'); // 3秒后自动关闭
            return;
        }
        if (!tagIdInput) {
            // alert("请填写作品标签");
            showToast('请填写作品标签', 2000, 'rgb(255 165 0)'); // 3秒后自动关闭
            return;
        }

        // 新作品信息
        _project_title = titleInput;
        _project_description = descriptionInput;
        _project_langsel = categoryIdInput;
        _project_difficulty = publishDifficultyInput;
        _project_tags = tagIdInput;
        _project_reprint = reprintIdInput;

        const form = new FormData();
        form.append("action", 'publish');
        form.append("title", titleInput);
        form.append("description", descriptionInput);
        form.append("status", statusInput);
        form.append("image", file);
        form.append("category_id", categoryIdInput);
        form.append("difficulty", publishDifficultyInput);
        form.append("tag_id", tagIdInput);
        form.append("reprint", reprintIdInput);
        form.append("post_id", editingID);

        const options = {
            method: 'POST',
            headers: {
                Authorization: 'Bearer ' + localStorage.getItem('token'),
            },
            body: form
        };

        fetch('https://gp.qutaojiao.com/api/create_scratch.php', options)
            .then(response => response.json())
            .then(response => {
                console.log(response);
                showToast('发布成功~', 2000, 'rgb(0 138 255)');

                // 发布成功之后设置标题,发布框的标题设置在项目标题框
                const projectTitle = document.querySelector('.project-title-input');
                const projectPublishTitle = document.getElementById("publish-title").value;
                projectTitle.value = projectPublishTitle;

                handleClose();
                // 在此处添加成功后的处理逻辑，例如显示成功提示、跳转页面等


            })
            .catch(err => console.error(err));

    });
}

// Toasts小提示函数
function showToast(message, duration, backgroundColor) {
    // 创建 toast 元素
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerText = message;

    // 设置 toast 样式
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background-color: ${backgroundColor};
      color: #fff;
      padding: 10px;
      padding-right: 30px;
      border-radius: 4px;
      z-index: 9999;
    `;

    // 添加 toast 到页面
    document.body.appendChild(toast);

    // 根据 duration 参数判断是否自动关闭
    if (duration > 0) {
        setTimeout(function () {
            // 关闭 toast
            document.body.removeChild(toast);
        }, duration);
    } else {
        // 创建关闭图标元素
        const closeIcon = document.createElement('span');
        closeIcon.className = 'toast-close-icon';
        closeIcon.innerHTML = 'X';

        // 设置关闭图标样式
        closeIcon.style.cssText = `
        position: absolute;
        top: 10px;
        right: 10px;
        cursor: pointer;
      `;

        // 添加关闭图标到 toast
        toast.appendChild(closeIcon);

        // 点击关闭图标时移除 toast
        closeIcon.addEventListener('click', function () {
            document.body.removeChild(toast);
        });
    }
}


//检测到浏览器存储中有项目ID
async function showConfirmationDialog() {
    return new Promise((resolve) => {
        // 创建弹窗元素
        const dialog = document.createElement('div');
        dialog.className = 'confirmation-dialog';

        // 设置弹窗样式
        dialog.style.cssText = `
        position: fixed;
        top: 30%;
        left: 50%;
        transform: translateX(-50%);
        background-color: #fff;
        border: 1px solid #ccc;
        padding: 20px;
        border-radius: 4px;
        z-index: 9999;
      `;

        // 创建文本元素
        const text = document.createElement('p');
        text.innerText = '是否加载上次的程序?';

        // 创建按钮容器
        const buttonContainer = document.createElement('div');
        buttonContainer.style.cssText = `
        display: flex;
        justify-content: center;
        margin-top: 20px;
      `;

        // 创建“是”按钮
        const yesButton = document.createElement('button');
        yesButton.innerText = '是';
        yesButton.style.cssText = `
        padding: 8px 16px;
        border-radius: 4px;
        background-color: #5cb85c;
        color: #fff;
        border: none;
        cursor: pointer;
        margin-right: 10px;
      `;

        // 创建“否”按钮
        const noButton = document.createElement('button');
        noButton.innerText = '否';
        noButton.style.cssText = `
        padding: 8px 16px;
        border-radius: 4px;
        background-color: #d9534f;
        color: #fff;
        border: none;
        cursor: pointer;
      `;

        // 点击“是”按钮时，调用resolve并传递true，然后移除弹窗
        yesButton.addEventListener('click', function () {
            resolve(true);
            document.body.removeChild(dialog);
        });

        // 点击“否”按钮时，调用resolve并传递false，然后移除弹窗
        noButton.addEventListener('click', function () {
            resolve(false);
            document.body.removeChild(dialog);
        });

        // 添加文本和按钮到弹窗
        buttonContainer.appendChild(yesButton);
        buttonContainer.appendChild(noButton);
        dialog.appendChild(text);
        dialog.appendChild(buttonContainer);

        // 添加弹窗到页面
        document.body.appendChild(dialog);
    });
}


// 显示保存和发布作品的按钮函数
function showButtons() {
    // 显示保存的按钮
    let menuButton = document.querySelector('.save-to-yun');
    menuButton.style.display = 'block';
    // 隐藏创建分支的按钮
    let menuButton2 = document.querySelector('.create-fork');
    menuButton2.style.display = 'none';
    // 显示发布的按钮
    let menuButton3 = document.querySelector('.publish-post');
    menuButton3.style.display = 'block';
}

// 隐藏保存和发布作品的按钮函数
function hideButtons() {
    // 隐藏保存的按钮
    let menuButton = document.querySelector('.save-to-yun');
    menuButton.style.display = 'none';
    // 显示创建分支的按钮
    let menuButton2 = document.querySelector('.create-fork');
    menuButton2.style.display = 'block';
    // 隐藏发布的按钮
    let menuButton3 = document.querySelector('.publish-post');
    menuButton3.style.display = 'none';
}

//设置项目标题的函数
function setProjectTitleUse(title) {
    var inputElement = document.querySelector('.project-title-input');
    inputElement.value = title;
}


// 定义关闭发布作品弹窗函数
// 定义 overlay 变量
let overlay;
const handleClose = () => {
    ReactDOM.unmountComponentAtNode(overlay);
    document.body.removeChild(overlay);
};


// 执行新增代码
window.onload = function () {
    if (!embedMode) {
        // 返回作品中心
        const returnbutton = document.querySelector('.return-center');
        returnbutton.addEventListener('click', function (event) {
            // 跳转到指定的URL地址
            window.location.href = "/works";
        });


        // 创建分支
        const button = document.querySelector('.create-fork');
        button.addEventListener('click', function (event) {
            showToast('克隆分支中...', 0, 'rgb(0 138 255)');
            createFork();
        });

        // 发布作品
        const publishButton = document.querySelector('.publish-post');
        publishButton.addEventListener('click', function (event) {
            console.log("8888888883283828382382388")
            // 初始化设置表单信息
            const projectTitleInput = document.querySelector('.project-title-input');
            // const publishTitle = document.getElementById('publish-title');

            // if (projectTitleInput && publishTitle) {
            //   const projectTitle = projectTitleInput.value || '未命名项目';
            //   publishTitle.value = projectTitle;
            // } else {
            //   console.error('无法找到相应的元素');
            // }


            const formStyle = {
                position: 'fixed',
                padding: '70px 30px',
                maxWidth: '500px',
                color: 'rgb(0, 0, 0)',
                width: '68%',
                height: '68%',
                border: 'none',
                zIndex: '1000',
                backgroundColor: 'rgb(255, 255, 255)',
                borderRadius: '20px',
                boxShadow: 'rgba(0, 0, 0, 0.2) 0px 0px 10px',
            };

            const formHeaderStyle = {
                backgroundColor: '#007ff5',
                position: 'absolute',
                width: '100%',
                height: '50px',
                top: '0',
                left: '0',
                borderRadius: '20px 20px 0 0',
            };

            const formHeaderTitle = {
                lineHeight: '50px',
                marginLeft: '20px',
                color: '#fff',
            };

            const formHeaderCloseButton = {
                background: 'none',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                fontSize: '14px',
                position: 'absolute',
                top: '10px',
                right: '10px',
                zIndex: '1000',
                lineHeight: '29px',
                backgroundColor: '#035cb0',
                width: '30px',
                textAlign: 'center',
                height: '30px',
                borderRadius: '100%',
            };


            const formLabelStyle = {
                display: 'grid',
                marginBottom: '10px',
            };

            const formLabelBlockStyle = {
                display: 'block',
                marginBottom: '10px',
            };



            const formInputStyle = {
                padding: '10px',
                marginBottom: '10px',
                borderRadius: '3px',
                border: '1px solid #ccc',
            };

            const formButtonContainerStyle = {
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: '20px',
            };

            const ifromePublishFormStyle = {
                display: 'flex',
                width: '100%',
                flexFlow: 'column',
            };



            overlay = document.createElement('div');
            overlay.className = 'scratch3-overlay';
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background-color: rgba(0, 0, 0, 0.5);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 999;
            `;



            const handlePublish = () => {
                // 调用 publish() 函数的代码
                publish();
            };

            const handleClose = () => {
                document.body.removeChild(overlay);
            };

            const form = (
                <div className="scratch3-form" style={formStyle}>
                    <div className="scratch3-form-header" style={formHeaderStyle}>
                        <h2 style={formHeaderTitle}>发布作品</h2>
                        <div style={formHeaderCloseButton} onClick={handleClose}>X</div>
                    </div>
                    <div className='publish-form' style={ifromePublishFormStyle}>
                        <label style={formLabelStyle}>
                            <span>作品标题：</span>
                            <input type="text" id="publish-title" name="title" style={formInputStyle} />
                        </label>
                        <label style={formLabelStyle}>
                            <span>作品描述：</span>
                            <textarea id="publish-description" name="description" style={formInputStyle} />
                        </label>
                        <label style={formLabelBlockStyle}>
                            <span>作品状态（不公开则发布不可见）：</span><br />
                            <input type="radio" id="publish-status-published" name="publish-status" value="public" checked /> 公开
                            <br />
                            <input type="radio" id="publish-status-draft" name="publish-status" value="private" /> 不公开
                        </label>
                        <label style={{ display: 'none' }}>
                            封面图片：
                            <input type="file" id="publish-image" name="image" style={formInputStyle} />
                        </label>
                        <label style={formLabelStyle}>
                            作品分类：
                            <select id="publish-category-id" name="category_id" style={formInputStyle}>
                                <option value="animations">动画</option>
                                <option value="art">艺术</option>
                                <option value="game">游戏</option>
                                <option value="music">音乐</option>
                                <option value="stories">故事</option>
                                <option value="tutorials">教程</option>
                            </select>
                        </label>
                        <label style={formLabelStyle}>
                            难易程度：
                            <select id="publish-difficulty" name="difficulty" style={formInputStyle}>
                                <option value="simple">简单</option>
                                <option value="general">一般</option>
                                <option value="difficult">困难</option>
                            </select>
                        </label>
                        <label style={formLabelStyle}>
                            作品标签（多个标签请用英文逗号,隔开）：
                            <input type="text" id="publish-tag-id" name="tag_id" style={formInputStyle} />
                        </label>
                        <label style={formLabelBlockStyle}>
                            可转载：
                            <input type="checkbox" id="publish-reprint" name="reprint" />
                        </label>
                        <div style={formButtonContainerStyle}>
                            <button type="submit" style={{ padding: '6px 20px', borderRadius: '20px', backgroundColor: 'hsl(209deg 100% 48%)', color: '#fff', border: 'none', cursor: 'pointer' }} id="publish-done" onClick={handlePublish}>确认</button>
                        </div>
                    </div>
                </div>
            );

            ReactDOM.render(form, overlay);
            document.body.appendChild(overlay);

            // 设置项目的原信息
            document.getElementById("publish-title").value = projectTitleInput.value;
            document.getElementById("publish-description").value = _project_description;
            document.getElementById("publish-category-id").value = _project_langsel;
            document.getElementById("publish-difficulty").value = _project_difficulty;
            document.getElementById("publish-tag-id").value = _project_tags;
            document.getElementById("publish-reprint").checked = _project_reprint;
        });




        // 点击 文件-我的作品 class为my-works的元素触发事件
        // 生成随机数
        const randomNum = Math.floor(Math.random() * 1000000);
        const iframeSrc = `/iframe_works?${randomNum}`;

        // 点击class为my-works的元素触发事件
        const myWorksButton = document.querySelector('.my-works');
        myWorksButton.addEventListener('click', function (event) {

            const formStyle = {
                position: 'fixed',
                padding: '70px 30px',
                maxWidth: '800px',
                color: 'rgb(0, 0, 0)',
                width: '68%',
                height: '68%',
                border: 'none',
                zIndex: '1000',
                backgroundColor: 'rgb(255, 255, 255)',
                borderRadius: '20px',
                boxShadow: 'rgba(0, 0, 0, 0.2) 0px 0px 10px',
            };

            const formHeaderStyle = {
                backgroundColor: '#007ff5',
                position: 'absolute',
                width: '100%',
                height: '50px',
                top: '0',
                left: '0',
                borderRadius: '20px 20px 0 0',
            };

            const formHeaderTitle = {
                lineHeight: '50px',
                marginLeft: '20px',
                color: '#fff',
            };

            const formHeaderCloseButton = {
                background: 'none',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                fontSize: '14px',
                position: 'absolute',
                top: '10px',
                right: '10px',
                zIndex: '1000',
                lineHeight: '29px',
                backgroundColor: '#035cb0',
                width: '30px',
                textAlign: 'center',
                height: '30px',
                borderRadius: '100%',
            };

            const ifromePublishFormStyle = {
                display: 'flex',
                width: '100%',
                height: '100%',
                flexFlow: 'column',
            };

            const handleClose = () => {
                document.body.removeChild(overlay);
            };

            overlay = document.createElement('div');
            overlay.className = 'scratch3-overlay';
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background-color: rgba(0, 0, 0, 0.5);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 999;
            `;

            const form = (
                <div className="scratch3-form" style={formStyle}>
                    <div className="scratch3-form-header" style={formHeaderStyle}>
                        <h2 style={formHeaderTitle}>我的作品</h2>
                        <div style={formHeaderCloseButton} onClick={handleClose}>X</div>
                    </div>
                    <div className='scratch3-form-body' style={ifromePublishFormStyle}>
                        <iframe src={iframeSrc} frameborder="0" style={{ width: '100%', height: '100%' }}></iframe>
                    </div>
                </div>
            );

            ReactDOM.render(form, overlay);
            document.body.appendChild(overlay);

        });

    }

};


// 浏览器事件
// 监听 beforeunload 事件
// window.addEventListener("beforeunload", function() {
//     // 在关闭页面时删除存储的值
//     localStorage.removeItem("editingID");
// });



export {
    SBFileUploaderHOC as default
};

